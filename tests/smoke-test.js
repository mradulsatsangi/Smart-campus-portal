const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Isolate test datastore & uploads in a temporary directory
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-portal-test-'));
process.env.DATA_DIR = tempDir;

const { createApp } = require('../server');
const db = require('../src/db');
const { clearAllSessionsForTests } = require('../src/auth');

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

// Valid minimal 1x1 PNG binary
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8ffff3f0005fe02fea7d650c70000000049454e44ae426082',
  'hex'
);

async function runTests() {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  let passed = 0;
  async function test(name, fn) {
    try {
      await fn();
      passed += 1;
      console.log(`PASS [${passed}]: ${name}`);
    } catch (err) {
      console.error(`FAIL: ${name}`);
      throw err;
    }
  }

  try {
    await test('1. Home page HTML renders 3-line hamburger & 10 portal sections', async () => {
      const res = await fetch(`${baseUrl}/`);
      assert.strictEqual(res.status, 200);
      const html = await res.text();
      assert(html.includes('id="sidebar-toggle"'));
      assert(html.includes('id="portal-sidebar"'));
      for (const sec of [
        'section-home',
        'section-helpdesk',
        'section-notices',
        'section-lost-found',
        'section-facilities',
        'section-bus-routes',
        'section-sports',
        'section-library',
        'section-attendance',
        'section-my-requests'
      ]) {
        assert(html.includes(`id="${sec}"`), `Missing ${sec}`);
      }
    });

    await test('2. Public metadata, portal summary, facilities (wifi match), notices, bus routes, sports', async () => {
      const meta = await (await fetch(`${baseUrl}/api/meta`)).json();
      assert(meta.categories.includes('IT Support'));
      assert.strictEqual(meta.maxEvidenceBytes, 3 * 1024 * 1024);

      const summary = await (await fetch(`${baseUrl}/api/portal-summary`)).json();
      assert.strictEqual(summary.totalHelpdeskCount, 8);

      const fac = await (await fetch(`${baseUrl}/api/facilities?q=wifi`)).json();
      assert(fac.facilities.some((f) => f.category === 'IT Support'));

      const notices = await (await fetch(`${baseUrl}/api/notices`)).json();
      assert(notices.notices.length >= 4);

      const routes = await (await fetch(`${baseUrl}/api/bus-routes`)).json();
      assert.strictEqual(routes.routes.length, 3);

      const sports = await (await fetch(`${baseUrl}/api/sports`)).json();
      assert.strictEqual(sports.summary.total, 7);
    });

    await test('3. Lost & Found masks personal reporter email publicly', async () => {
      const lf = await (await fetch(`${baseUrl}/api/lost-found`)).json();
      const item = lf.items.find((i) => i.id === 'LF-102');
      assert(item);
      assert.strictEqual(item.reporterEmail, undefined);
      assert(item.reporterLabel.includes('***@campus.edu'));
    });

    await test('4. Unauthenticated requests to protected endpoints return 401', async () => {
      for (const [method, endpoint] of [
        ['GET', '/api/tickets'],
        ['GET', '/api/tickets/CAMP-101'],
        ['PATCH', '/api/tickets/CAMP-101'],
        ['POST', '/api/tickets'],
        ['GET', '/api/library-requests'],
        ['POST', '/api/admin/reset']
      ]) {
        const res = await fetch(`${baseUrl}${endpoint}`, { method });
        assert.strictEqual(res.status, 401, `${method} ${endpoint} should be 401`);
      }
    });

    await test('5. Passwords in datastore are scrypt-hashed (never plain text)', async () => {
      const raw = fs.readFileSync(db.getDataFile(), 'utf8');
      assert(!raw.includes('Student@123'), 'Plain text student password found in datastore!');
      assert(!raw.includes('Staff@123'), 'Plain text staff password found in datastore!');
      const parsed = JSON.parse(raw);
      assert(parsed.users.every((u) => u.passwordHash && u.passwordHash.includes(':')));
    });

    await test('6. Registration validates institutional email & phone, rejects staff login with student creds', async () => {
      const badEmail = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test User',
          email: 'user@gmail.com',
          password: 'Password123'
        })
      });
      assert.strictEqual(badEmail.status, 400);

      const badPhone = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test User',
          email: 'rohan.verma@campus.edu',
          phone: 'invalid-phone',
          password: 'Password123'
        })
      });
      assert.strictEqual(badPhone.status, 400);

      const goodReg = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Rohan Verma',
          email: 'rohan.verma@campus.edu',
          phone: '+91 98111 22334',
          password: 'Password123'
        })
      });
      assert.strictEqual(goodReg.status, 201);
      const regJson = await goodReg.json();
      assert.strictEqual(regJson.user.role, 'student');

      // Student cannot log in via Staff portalType
      const crossLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aarav.sharma@campus.edu',
          password: 'Student@123',
          portalType: 'staff'
        })
      });
      assert.strictEqual(crossLogin.status, 401);
    });

    let aaravCookie = '';
    await test('7. Student Login scopes tickets & library requests strictly to own account and blocks admin actions', async () => {
      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'aarav.sharma@campus.edu',
          password: 'Student@123',
          portalType: 'student'
        })
      });
      assert.strictEqual(loginRes.status, 200);
      aaravCookie = extractCookie(loginRes);
      assert(aaravCookie.includes('camp_session='));

      const myTickets = await (
        await fetch(`${baseUrl}/api/tickets`, { headers: { Cookie: aaravCookie } })
      ).json();
      assert.strictEqual(myTickets.scope, 'own');
      assert(myTickets.tickets.length === 4);
      assert(myTickets.tickets.every((t) => t.reporterEmail === 'aarav.sharma@campus.edu'));

      // Forbidden from viewing Priya's ticket CAMP-102
      const priyaTicketRes = await fetch(`${baseUrl}/api/tickets/CAMP-102`, {
        headers: { Cookie: aaravCookie }
      });
      assert.strictEqual(priyaTicketRes.status, 403);

      // Forbidden from staff-only endpoints
      const staffPatch = await fetch(`${baseUrl}/api/tickets/CAMP-101`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: aaravCookie },
        body: JSON.stringify({ status: 'Resolved' })
      });
      assert.strictEqual(staffPatch.status, 403);

      const sportsPatch = await fetch(`${baseUrl}/api/sports/SPT-101`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: aaravCookie },
        body: JSON.stringify({ status: 'Issued' })
      });
      assert.strictEqual(sportsPatch.status, 403);

      const noticePost = await fetch(`${baseUrl}/api/notices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: aaravCookie },
        body: JSON.stringify({ title: 'Fake Notice', description: 'Should fail' })
      });
      assert.strictEqual(noticePost.status, 403);
    });

    await test('8. Photo evidence rejects spoofed/oversized files and accepts valid PNG with owner/staff access only', async () => {
      // Spoofed PNG (plain text)
      const badForm = new FormData();
      badForm.append('title', 'Broken projector in Hall 2');
      badForm.append('location', 'Hall 2');
      badForm.append('description', 'Projector bulb will not turn on during lecture.');
      badForm.append('evidence', new Blob(['not a real png'], { type: 'image/png' }), 'fake.png');
      const badRes = await fetch(`${baseUrl}/api/tickets`, {
        method: 'POST',
        headers: { Cookie: aaravCookie },
        body: badForm
      });
      assert.strictEqual(badRes.status, 400);

      // Oversized file (> 3 MB)
      const bigForm = new FormData();
      bigForm.append('title', 'Broken projector in Hall 2');
      bigForm.append('location', 'Hall 2');
      bigForm.append('description', 'Projector bulb will not turn on during lecture.');
      bigForm.append(
        'evidence',
        new Blob([Buffer.alloc(3 * 1024 * 1024 + 512, 0)], { type: 'image/png' }),
        'huge.png'
      );
      const bigRes = await fetch(`${baseUrl}/api/tickets`, {
        method: 'POST',
        headers: { Cookie: aaravCookie },
        body: bigForm
      });
      assert.strictEqual(bigRes.status, 400);

      // Valid PNG upload + AI Triage
      const goodForm = new FormData();
      goodForm.append('title', 'Wi-Fi outage in Exam Lab');
      goodForm.append('location', 'Exam Lab 1');
      goodForm.append('description', 'Campus Wi-Fi is down and our online quiz starts soon!');
      goodForm.append('reporterPhone', '+91 98765 43210');
      goodForm.append('evidence', new Blob([VALID_PNG_BUFFER], { type: 'image/png' }), 'router.png');
      const goodRes = await fetch(`${baseUrl}/api/tickets`, {
        method: 'POST',
        headers: { Cookie: aaravCookie },
        body: goodForm
      });
      assert.strictEqual(goodRes.status, 201);
      const created = await goodRes.json();
      assert.strictEqual(created.ticket.id, 'CAMP-109');
      assert.strictEqual(created.ticket.category, 'IT Support');
      assert.strictEqual(created.ticket.priority, 'Urgent');
      assert(created.ticket.evidence && created.ticket.evidence.url.includes('/api/tickets/CAMP-109/evidence'));

      // Owner can view evidence
      const ownerEvRes = await fetch(`${baseUrl}/api/tickets/CAMP-109/evidence`, {
        headers: { Cookie: aaravCookie }
      });
      assert.strictEqual(ownerEvRes.status, 200);
      assert.strictEqual(ownerEvRes.headers.get('content-type'), 'image/png');

      // Another student (Priya) CANNOT view Aarav's evidence
      const priyaLogin = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'priya.nair@campus.edu',
          password: 'Student@123',
          portalType: 'student'
        })
      });
      const priyaCookie = extractCookie(priyaLogin);
      const priyaEvRes = await fetch(`${baseUrl}/api/tickets/CAMP-109/evidence`, {
        headers: { Cookie: priyaCookie }
      });
      assert.strictEqual(priyaEvRes.status, 403);
    });

    let staffCookie = '';
    await test('9. Staff Login accesses all tickets, views evidence, updates dept/priority/status, sports, library & notices', async () => {
      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin.helpdesk@campus.edu',
          password: 'Staff@123',
          portalType: 'staff'
        })
      });
      assert.strictEqual(loginRes.status, 200);
      staffCookie = extractCookie(loginRes);

      const allTickets = await (
        await fetch(`${baseUrl}/api/tickets`, { headers: { Cookie: staffCookie } })
      ).json();
      assert.strictEqual(allTickets.scope, 'all');
      assert.strictEqual(allTickets.tickets.length, 9);

      const staffEvRes = await fetch(`${baseUrl}/api/tickets/CAMP-109/evidence`, {
        headers: { Cookie: staffCookie }
      });
      assert.strictEqual(staffEvRes.status, 200);

      const patchTicket = await fetch(`${baseUrl}/api/tickets/CAMP-109`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
        body: JSON.stringify({
          status: 'In Progress',
          priority: 'High',
          category: 'IT Support',
          staffNote: 'Engineer inspecting router switch.'
        })
      });
      assert.strictEqual(patchTicket.status, 200);
      const updated = await patchTicket.json();
      assert.strictEqual(updated.ticket.status, 'In Progress');
      assert(updated.ticket.history.length >= 2);

      // Sports checkout & return
      const sp1 = await fetch(`${baseUrl}/api/sports/SPT-101`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
        body: JSON.stringify({ status: 'Issued', borrower: 'Test Student' })
      });
      assert.strictEqual(sp1.status, 200);
      const sp2 = await fetch(`${baseUrl}/api/sports/SPT-101`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
        body: JSON.stringify({ status: 'Available' })
      });
      assert.strictEqual(sp2.status, 200);

      // Library Desk update
      const libPatch = await fetch(`${baseUrl}/api/library-requests/LIB-102`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
        body: JSON.stringify({ status: 'Approved', librarianNote: 'Verified at desk.' })
      });
      assert.strictEqual(libPatch.status, 200);

      // Publish Notice
      const noticeRes = await fetch(`${baseUrl}/api/notices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
        body: JSON.stringify({
          title: 'Workshop Verification Notice',
          category: 'General',
          description: 'Published by authorized staff account during smoke test.'
        })
      });
      assert.strictEqual(noticeRes.status, 201);
    });

    await test('10. Logout revokes session token server-side', async () => {
      const outRes = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Cookie: aaravCookie }
      });
      assert.strictEqual(outRes.status, 200);

      const afterOut = await fetch(`${baseUrl}/api/tickets`, {
        headers: { Cookie: aaravCookie }
      });
      assert.strictEqual(afterOut.status, 401);
    });

    await test('11. Non-destructive store migration preserves legacy tickets', async () => {
      const legacyPath = path.join(tempDir, 'legacy.json');
      fs.writeFileSync(
        legacyPath,
        JSON.stringify({
          tickets: [{ id: 'CAMP-999', title: 'Legacy Ticket', status: 'Open', priority: 'Medium' }]
        }),
        'utf8'
      );
      process.env.DATA_FILE = legacyPath;
      const migrated = db.ensureStore();
      assert(migrated.tickets.some((t) => t.id === 'CAMP-999'));
      assert(Array.isArray(migrated.users) && migrated.users.length >= 4);
      assert(Array.isArray(migrated.facilities) && migrated.facilities.length >= 7);
      delete process.env.DATA_FILE;
    });

    console.log(`\nALL ${passed} TESTS PASSED.`);
  } finally {
    clearAllSessionsForTests();
    server.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
