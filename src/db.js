const fs = require('fs');
const path = require('path');
const { hashPassword, verifyPassword } = require('./auth');

const STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'];
const PRIORITY_ORDER = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
const STATUS_ORDER = { Open: 0, 'In Progress': 1, Resolved: 2, Closed: 3 };

function getDataFile() {
  if (process.env.DATA_FILE) {
    return path.resolve(process.env.DATA_FILE);
  }
  const dir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(__dirname, '..', 'data');
  return path.join(dir, 'tickets.json');
}

function getDataDir() {
  return path.dirname(getDataFile());
}

function getUploadsDir() {
  return path.join(getDataDir(), 'uploads');
}

function buildSeedUsers() {
  return [
    {
      id: 'USR-STU-1',
      name: 'Aarav Sharma',
      email: 'aarav.sharma@campus.edu',
      phone: '+91 98765 43210',
      role: 'student',
      department: 'B.Tech CSE (3rd Year)',
      passwordHash: hashPassword('Student@123'),
      isDemoAccount: true,
      createdAt: '2026-12-01T09:00:00.000Z'
    },
    {
      id: 'USR-STU-2',
      name: 'Priya Nair',
      email: 'priya.nair@campus.edu',
      phone: '+91 98220 11223',
      role: 'student',
      department: 'B.Tech IT (2nd Year)',
      passwordHash: hashPassword('Student@123'),
      isDemoAccount: true,
      createdAt: '2026-12-01T09:05:00.000Z'
    },
    {
      id: 'USR-STAFF-1',
      name: 'Dr. Meera Kulkarni',
      email: 'admin.helpdesk@campus.edu',
      phone: 'Ext. 4001',
      role: 'staff',
      department: 'All Departments',
      passwordHash: hashPassword('Staff@123'),
      isDemoAccount: true,
      createdAt: '2026-12-01T08:00:00.000Z'
    },
    {
      id: 'USR-STAFF-2',
      name: 'Vikram Rao',
      email: 'it.lead@campus.edu',
      phone: 'Ext. 4102',
      role: 'staff',
      department: 'IT Support',
      passwordHash: hashPassword('Staff@123'),
      isDemoAccount: true,
      createdAt: '2026-12-01T08:05:00.000Z'
    }
  ];
}

function buildSeedTickets() {
  return [
    {
      id: 'CAMP-101',
      title: 'Library 2nd floor Wi-Fi outage during online quiz',
      description:
        'The Wi-Fi in Library 2nd floor has been down for 2 hours and 40 students have an online quiz starting shortly.',
      location: 'Central Library, 2nd Floor',
      reporterName: 'Aarav Sharma',
      reporterEmail: 'aarav.sharma@campus.edu',
      reporterPhone: '+91 98765 43210',
      category: 'IT Support',
      priority: 'Urgent',
      status: 'In Progress',
      aiSummary: 'Library 2F Wi-Fi outage impacting active online quiz.',
      suggestedAction: 'Inspect and reboot Access Point AP-LIB-2F immediately.',
      triageMode: 'smart-fallback',
      staffNote: 'Network technician dispatched to Library 2nd floor rack.',
      evidence: null,
      createdAt: '2026-12-10T08:30:00.000Z',
      updatedAt: '2026-12-10T08:45:00.000Z',
      history: [
        {
          at: '2026-12-10T08:30:00.000Z',
          actor: 'Aarav Sharma (Student)',
          action: 'Ticket submitted & auto-triaged to IT Support (Urgent).'
        },
        {
          at: '2026-12-10T08:45:00.000Z',
          actor: 'Vikram Rao (Staff)',
          action: 'Status changed to In Progress — Network technician dispatched to Library 2nd floor rack.'
        }
      ]
    },
    {
      id: 'CAMP-102',
      title: 'Water pipe leakage in Hostel B washroom',
      description:
        'A ceiling pipe near Room 204 washroom is leaking continuously and water is pooling in the corridor.',
      location: 'Hostel B, 2nd Floor',
      reporterName: 'Priya Nair',
      reporterEmail: 'priya.nair@campus.edu',
      reporterPhone: '+91 98220 11223',
      category: 'Facilities',
      priority: 'High',
      status: 'Open',
      aiSummary: 'Continuous ceiling pipe leak in Hostel B 2nd floor.',
      suggestedAction: 'Shut off branch valve and send plumber to Hostel B.',
      triageMode: 'smart-fallback',
      staffNote: '',
      evidence: null,
      createdAt: '2026-12-10T09:10:00.000Z',
      updatedAt: '2026-12-10T09:10:00.000Z',
      history: [
        {
          at: '2026-12-10T09:10:00.000Z',
          actor: 'Priya Nair (Student)',
          action: 'Ticket submitted & auto-triaged to Facilities (High).'
        }
      ]
    },
    {
      id: 'CAMP-103',
      title: 'Main Seminar Hall rear door lock jammed',
      description:
        'The electronic exit lock on the rear door of Main Seminar Hall is stuck and cannot be latched properly.',
      location: 'Academic Block A, Main Seminar Hall',
      reporterName: 'Aarav Sharma',
      reporterEmail: 'aarav.sharma@campus.edu',
      reporterPhone: '+91 98765 43210',
      category: 'Campus Security',
      priority: 'High',
      status: 'Open',
      aiSummary: 'Jammed rear door lock at Main Seminar Hall.',
      suggestedAction: 'Send security officer and locksmith to secure entrance.',
      triageMode: 'smart-fallback',
      staffNote: '',
      evidence: null,
      createdAt: '2026-12-10T09:40:00.000Z',
      updatedAt: '2026-12-10T09:40:00.000Z',
      history: [
        {
          at: '2026-12-10T09:40:00.000Z',
          actor: 'Aarav Sharma (Student)',
          action: 'Ticket submitted & auto-triaged to Campus Security (High).'
        }
      ]
    },
    {
      id: 'CAMP-104',
      title: 'Exam portal login error when downloading admit card',
      description:
        'Every time I sign in to the exam portal, it loops back to the login screen without showing my admit card.',
      location: 'Online / Exam Portal',
      reporterName: 'Priya Nair',
      reporterEmail: 'priya.nair@campus.edu',
      reporterPhone: '+91 98220 11223',
      category: 'Academics & Exams',
      priority: 'Medium',
      status: 'In Progress',
      aiSummary: 'Exam portal session loop blocking admit card download.',
      suggestedAction: 'Verify student enrollment flag and clear portal cache.',
      triageMode: 'smart-fallback',
      staffNote: 'Exam Cell verifying semester registration status.',
      evidence: null,
      createdAt: '2026-12-10T10:15:00.000Z',
      updatedAt: '2026-12-10T11:00:00.000Z',
      history: [
        {
          at: '2026-12-10T10:15:00.000Z',
          actor: 'Priya Nair (Student)',
          action: 'Ticket submitted & auto-triaged to Academics & Exams (Medium).'
        },
        {
          at: '2026-12-10T11:00:00.000Z',
          actor: 'Dr. Meera Kulkarni (Staff)',
          action: 'Status changed to In Progress — Exam Cell verifying semester registration status.'
        }
      ]
    },
    {
      id: 'CAMP-105',
      title: 'Hostel A water cooler not cooling properly',
      description:
        'The drinking water cooler on the ground floor of Hostel A is dispensing lukewarm water since yesterday.',
      location: 'Hostel A, Ground Floor',
      reporterName: 'Aarav Sharma',
      reporterEmail: 'aarav.sharma@campus.edu',
      reporterPhone: '+91 98765 43210',
      category: 'Hostel & Mess',
      priority: 'Medium',
      status: 'Resolved',
      aiSummary: 'Hostel A ground floor water cooler compressor issue.',
      suggestedAction: 'Schedule technician check on cooler thermostat.',
      triageMode: 'smart-fallback',
      staffNote: 'Thermostat replaced and water temperature verified.',
      evidence: null,
      createdAt: '2026-12-09T14:20:00.000Z',
      updatedAt: '2026-12-10T07:50:00.000Z',
      history: [
        {
          at: '2026-12-09T14:20:00.000Z',
          actor: 'Aarav Sharma (Student)',
          action: 'Ticket submitted & auto-triaged to Hostel & Mess (Medium).'
        },
        {
          at: '2026-12-10T07:50:00.000Z',
          actor: 'Dr. Meera Kulkarni (Staff)',
          action: 'Status changed to Resolved — Thermostat replaced and water temperature verified.'
        }
      ]
    },
    {
      id: 'CAMP-106',
      title: 'Lecture Hall 3 projector HDMI cable loose',
      description:
        'The podium HDMI cable flickers whenever someone touches the lectern during morning lectures.',
      location: 'Academic Block B, Lecture Hall 3',
      reporterName: 'Priya Nair',
      reporterEmail: 'priya.nair@campus.edu',
      reporterPhone: '+91 98220 11223',
      category: 'IT Support',
      priority: 'Low',
      status: 'Open',
      aiSummary: 'Loose HDMI cable at Lecture Hall 3 podium projector.',
      suggestedAction: 'Replace HDMI patch cable during break hours.',
      triageMode: 'smart-fallback',
      staffNote: '',
      evidence: null,
      createdAt: '2026-12-10T11:25:00.000Z',
      updatedAt: '2026-12-10T11:25:00.000Z',
      history: [
        {
          at: '2026-12-10T11:25:00.000Z',
          actor: 'Priya Nair (Student)',
          action: 'Ticket submitted & auto-triaged to IT Support (Low).'
        }
      ]
    },
    {
      id: 'CAMP-107',
      title: 'Computer Lab 4 printer offline',
      description:
        'Lab 4 network printer shows offline status for all student terminals ahead of lab report submission.',
      location: 'Innovation Wing, Lab 4',
      reporterName: 'Aarav Sharma',
      reporterEmail: 'aarav.sharma@campus.edu',
      reporterPhone: '+91 98765 43210',
      category: 'IT Support',
      priority: 'High',
      status: 'Open',
      aiSummary: 'Computer Lab 4 shared printer unreachable.',
      suggestedAction: 'Check print spooler and ethernet port in Lab 4.',
      triageMode: 'smart-fallback',
      staffNote: '',
      evidence: null,
      createdAt: '2026-12-11T08:00:00.000Z',
      updatedAt: '2026-12-11T08:00:00.000Z',
      history: [
        {
          at: '2026-12-11T08:00:00.000Z',
          actor: 'Aarav Sharma (Student)',
          action: 'Ticket submitted & auto-triaged to IT Support (High).'
        }
      ]
    },
    {
      id: 'CAMP-108',
      title: 'Library Reading Room ceiling fan rattling',
      description:
        'Ceiling fan #4 in the quiet reading room makes a loud clicking sound at medium speed.',
      location: 'Central Library, 1st Floor Reading Room',
      reporterName: 'Priya Nair',
      reporterEmail: 'priya.nair@campus.edu',
      reporterPhone: '+91 98220 11223',
      category: 'Library',
      priority: 'Low',
      status: 'Resolved',
      aiSummary: 'Noisy ceiling fan in Library 1F Reading Room.',
      suggestedAction: 'Tighten fan mount and lubricate bearing.',
      triageMode: 'smart-fallback',
      staffNote: 'Maintenance tightened mounting bracket after closing hours.',
      evidence: null,
      createdAt: '2026-12-08T16:10:00.000Z',
      updatedAt: '2026-12-09T10:15:00.000Z',
      history: [
        {
          at: '2026-12-08T16:10:00.000Z',
          actor: 'Priya Nair (Student)',
          action: 'Ticket submitted & auto-triaged to Library (Low).'
        },
        {
          at: '2026-12-09T10:15:00.000Z',
          actor: 'Dr. Meera Kulkarni (Staff)',
          action: 'Status changed to Resolved — Maintenance tightened mounting bracket after closing hours.'
        }
      ]
    }
  ];
}

function buildSeedFacilities() {
  return [
    {
      id: 'FAC-1',
      name: 'IT Helpdesk & Network Center',
      category: 'IT Support',
      location: 'Innovation Block, Ground Floor, Room 104',
      contactPerson: 'Vikram Rao (Sample Contact)',
      contactInfo: 'it-desk@campus.edu • Ext. 4102',
      hours: 'Mon–Sat, 8:30 AM – 6:30 PM',
      handles: ['Campus Wi-Fi', 'LMS & Portal Logins', 'Classroom Projectors', 'Lab PCs & Printers'],
      isSample: true
    },
    {
      id: 'FAC-2',
      name: 'Campus Maintenance & Estate Office',
      category: 'Facilities',
      location: 'Admin Annex, Basement Wing B',
      contactPerson: 'Suresh Verma (Sample Contact)',
      contactInfo: 'maintenance@campus.edu • Ext. 4210',
      hours: 'Mon–Sat, 8:00 AM – 7:00 PM (24/7 Emergency Electrical)',
      handles: ['Plumbing & Water Leaks', 'Electrical Outages', 'AC & Fans', 'Classroom Furniture'],
      isSample: true
    },
    {
      id: 'FAC-3',
      name: 'Hostel Warden & Mess Office',
      category: 'Hostel & Mess',
      location: 'Hostel A Courtyard, Warden Cabin',
      contactPerson: 'Anjali Deshmukh (Sample Contact)',
      contactInfo: 'warden@campus.edu • Ext. 4305',
      hours: 'Daily, 7:30 AM – 9:30 PM',
      handles: ['Dorm Room Repairs', 'Drinking Water Coolers', 'Mess Hygiene & Timings', 'Laundry Area'],
      isSample: true
    },
    {
      id: 'FAC-4',
      name: 'Academic Affairs & Exam Cell',
      category: 'Academics & Exams',
      location: 'Main Academic Block, 1st Floor, Room 202',
      contactPerson: 'Prof. R. Subramanian (Sample Contact)',
      contactInfo: 'exams@campus.edu • Ext. 4412',
      hours: 'Mon–Fri, 9:30 AM – 5:00 PM',
      handles: ['Admit Cards', 'Attendance Queries', 'Exam Timetables', 'Grade & Registration Issues'],
      isSample: true
    },
    {
      id: 'FAC-5',
      name: 'Campus Security Control Room',
      category: 'Campus Security',
      location: 'Main Gate Security Plaza',
      contactPerson: 'Capt. Arvind Singh (Sample Contact)',
      contactInfo: 'security@campus.edu • Ext. 4999 (24/7)',
      hours: '24/7 Active Desk',
      handles: ['Broken Door Locks', 'ID Card Access', 'CCTV & Gate Safety', 'Lost & Found Safekeeping'],
      isSample: true
    },
    {
      id: 'FAC-6',
      name: 'Central Library Circulation Desk',
      category: 'Library',
      location: 'Central Library, Ground Floor Atrium',
      contactPerson: 'Kavita Menon (Sample Contact)',
      contactInfo: 'library@campus.edu • Ext. 4501',
      hours: 'Mon–Sat, 8:00 AM – 9:00 PM',
      handles: ['Book Issues & Returns', 'Book Renewals', 'Reading Room Quiet Zones', 'E-Journal Access'],
      isSample: true
    },
    {
      id: 'FAC-7',
      name: 'Sports & Athletics Complex',
      category: 'Sports & Athletics',
      location: 'Indoor Stadium Pavilion, Counter 1',
      contactPerson: 'Coach Deepak Negi (Sample Contact)',
      contactInfo: 'sports@campus.edu • Ext. 4608',
      hours: 'Daily, 6:00 AM – 8:30 PM',
      handles: ['Equipment Issue/Return', 'Court Bookings', 'Gym Access', 'Tournament Gear'],
      isSample: true
    }
  ];
}

function buildSeedSportsEquipment() {
  return [
    {
      id: 'SPT-101',
      name: 'Yonex Badminton Racket Set (Pair + Shuttles)',
      category: 'Racket Sports',
      counter: 'Indoor Court Desk',
      status: 'Available',
      borrower: '',
      updatedAt: '2026-12-10T08:00:00.000Z',
      isSample: true
    },
    {
      id: 'SPT-102',
      name: 'Nivia Official Size 5 Football',
      category: 'Field Sports',
      counter: 'Main Ground Gear Room',
      status: 'Issued',
      borrower: 'Sample: CSE 3rd Year Team',
      updatedAt: '2026-12-10T09:15:00.000Z',
      isSample: true
    },
    {
      id: 'SPT-103',
      name: 'Spalding Indoor Basketball',
      category: 'Court Sports',
      counter: 'Indoor Court Desk',
      status: 'Available',
      borrower: '',
      updatedAt: '2026-12-10T08:00:00.000Z',
      isSample: true
    },
    {
      id: 'SPT-104',
      name: 'Cricket Practice Kit (Bat, Pads, 2 Leather Balls)',
      category: 'Field Sports',
      counter: 'Main Ground Gear Room',
      status: 'Available',
      borrower: '',
      updatedAt: '2026-12-10T08:00:00.000Z',
      isSample: true
    },
    {
      id: 'SPT-105',
      name: 'Table Tennis Paddles (4x) & 3-Star Balls',
      category: 'Indoor Games',
      counter: 'Student Activity Center',
      status: 'Issued',
      borrower: 'Sample: Hostel B Rec Room',
      updatedAt: '2026-12-10T10:30:00.000Z',
      isSample: true
    },
    {
      id: 'SPT-106',
      name: 'Tournament Chess Board & Digital Clock',
      category: 'Indoor Games',
      counter: 'Student Activity Center',
      status: 'Available',
      borrower: '',
      updatedAt: '2026-12-10T08:00:00.000Z',
      isSample: true
    },
    {
      id: 'SPT-107',
      name: 'Volleyball & Portable Net Tension Kit',
      category: 'Court Sports',
      counter: 'Main Ground Gear Room',
      status: 'Available',
      borrower: '',
      updatedAt: '2026-12-10T08:00:00.000Z',
      isSample: true
    }
  ];
}

function buildSeedLibraryRequests() {
  return [
    {
      id: 'LIB-101',
      requestType: 'Book Renewal',
      bookTitle: 'Introduction to Algorithms (CLRS 4th Ed.)',
      bookCode: 'QA76.6 .C662',
      studentName: 'Aarav Sharma',
      studentEmail: 'aarav.sharma@campus.edu',
      notes: 'Need 7 extra days for semester project reference.',
      status: 'Approved',
      librarianNote: 'Renewed for 7 days (Sample record).',
      createdAt: '2026-12-09T11:00:00.000Z',
      updatedAt: '2026-12-09T13:15:00.000Z',
      isSample: true,
      history: [
        { at: '2026-12-09T11:00:00.000Z', actor: 'Aarav Sharma', action: 'Submitted Book Renewal request.' },
        { at: '2026-12-09T13:15:00.000Z', actor: 'Library Staff', action: 'Marked Approved — Renewed for 7 days (Sample record).' }
      ]
    },
    {
      id: 'LIB-102',
      requestType: 'Book Return',
      bookTitle: 'Clean Code: A Handbook of Agile Software Craftsmanship',
      bookCode: 'QA76.76 .M37',
      studentName: 'Aarav Sharma',
      studentEmail: 'aarav.sharma@campus.edu',
      notes: 'Dropped in Ground Floor return slot at 10 AM.',
      status: 'Pending',
      librarianNote: '',
      createdAt: '2026-12-10T10:05:00.000Z',
      updatedAt: '2026-12-10T10:05:00.000Z',
      isSample: true,
      history: [
        { at: '2026-12-10T10:05:00.000Z', actor: 'Aarav Sharma', action: 'Submitted Book Return request.' }
      ]
    },
    {
      id: 'LIB-103',
      requestType: 'Book Renewal',
      bookTitle: 'Designing Data-Intensive Applications',
      bookCode: 'QA76.9 .K57',
      studentName: 'Priya Nair',
      studentEmail: 'priya.nair@campus.edu',
      notes: 'Preparing for distributed systems viva.',
      status: 'Completed',
      librarianNote: 'Renewal processed at Circulation Counter 2.',
      createdAt: '2026-12-08T15:30:00.000Z',
      updatedAt: '2026-12-09T09:10:00.000Z',
      isSample: true,
      history: [
        { at: '2026-12-08T15:30:00.000Z', actor: 'Priya Nair', action: 'Submitted Book Renewal request.' },
        { at: '2026-12-09T09:10:00.000Z', actor: 'Library Staff', action: 'Marked Completed — Renewal processed at Circulation Counter 2.' }
      ]
    }
  ];
}

function buildSeedNotices() {
  return [
    {
      id: 'NOT-101',
      title: 'Sample Notice: Scheduled Campus Wi-Fi Maintenance Window',
      date: '2026-12-14',
      category: 'IT & Network',
      description:
        'Sample announcement: Core router firmware updates will run Sunday 2:00 AM – 4:00 AM across Academic Blocks A & B.',
      postedBy: 'IT Helpdesk (Sample)',
      isSample: true,
      createdAt: '2026-12-10T07:00:00.000Z'
    },
    {
      id: 'NOT-102',
      title: 'Sample Notice: End-Semester Exam Admit Card Verification',
      date: '2026-12-15',
      category: 'Academics',
      description:
        'Sample announcement: Students with portal login or attendance clearance questions should submit an Academics & Exams ticket before Friday 4:00 PM.',
      postedBy: 'Exam Cell (Sample)',
      isSample: true,
      createdAt: '2026-12-10T08:00:00.000Z'
    },
    {
      id: 'NOT-103',
      title: 'Sample Notice: Central Library Extended Reading Hours',
      date: '2026-12-12',
      category: 'Library',
      description:
        'Sample announcement: Ground & 1st floor reading rooms stay open until 11:00 PM during exam preparation weeks.',
      postedBy: 'Central Library (Sample)',
      isSample: true,
      createdAt: '2026-12-09T12:00:00.000Z'
    },
    {
      id: 'NOT-104',
      title: 'Sample Notice: Inter-Department Badminton & Chess Trials',
      date: '2026-12-18',
      category: 'Events & Sports',
      description:
        'Sample announcement: Register at the Sports Complex Indoor Court Desk; check equipment availability in the Sports Equipment tab.',
      postedBy: 'Sports Complex (Sample)',
      isSample: true,
      createdAt: '2026-12-08T10:00:00.000Z'
    }
  ];
}

function buildSeedLostFound() {
  return [
    {
      id: 'LF-101',
      type: 'Found',
      itemName: 'Blue Insulated Water Bottle (Steel)',
      location: 'Central Library, 2nd Floor Table 6',
      date: '2026-12-10',
      description: 'Found near charging pillar; handed to Security Control Room.',
      status: 'Unclaimed',
      reporterName: 'Kavita Menon (Sample)',
      reporterEmail: 'library@campus.edu',
      isSample: true,
      createdAt: '2026-12-10T11:30:00.000Z'
    },
    {
      id: 'LF-102',
      type: 'Lost',
      itemName: 'Casio Scientific Calculator (fx-991EX)',
      location: 'Academic Block B, Lecture Hall 3',
      date: '2026-12-10',
      description: 'Black slide cover with initials A.S. scratched on back.',
      status: 'Unclaimed',
      reporterName: 'Aarav Sharma',
      reporterEmail: 'aarav.sharma@campus.edu',
      isSample: true,
      createdAt: '2026-12-10T13:10:00.000Z'
    },
    {
      id: 'LF-103',
      type: 'Found',
      itemName: 'USB-C Laptop Charger (65W)',
      location: 'Innovation Wing, Lab 4',
      date: '2026-12-09',
      description: 'Left plugged into workstation #12.',
      status: 'Claimed',
      reporterName: 'Vikram Rao',
      reporterEmail: 'it.lead@campus.edu',
      isSample: true,
      createdAt: '2026-12-09T17:00:00.000Z'
    },
    {
      id: 'LF-104',
      type: 'Lost',
      itemName: 'Spiral Physics Lab Notebook',
      location: 'Main Canteen Outdoor Seating',
      date: '2026-12-11',
      description: 'Teal cover with graph sheets tucked inside.',
      status: 'Unclaimed',
      reporterName: 'Priya Nair',
      reporterEmail: 'priya.nair@campus.edu',
      isSample: true,
      createdAt: '2026-12-11T09:00:00.000Z'
    }
  ];
}

function buildSeedBusRoutes() {
  return [
    {
      id: 'BUS-1',
      routeName: 'Sample Route R1: City Center ↔ Main Gate',
      stops: ['City Center Plaza', 'Metro Station East', 'Tech Park Gate', 'Campus Main Gate'],
      morningDepartures: ['07:30 AM', '08:15 AM', '09:00 AM'],
      eveningDepartures: ['04:30 PM', '05:30 PM', '06:30 PM'],
      notes: 'Static sample timetable only (no live GPS tracking).',
      isSample: true
    },
    {
      id: 'BUS-2',
      routeName: 'Sample Route R2: Hostel Loop ↔ Academic Block',
      stops: ['Hostel A', 'Hostel B', 'Sports Complex', 'Central Library', 'Academic Block A'],
      morningDepartures: ['08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM'],
      eveningDepartures: ['04:00 PM', '05:00 PM', '06:00 PM'],
      notes: 'Runs Mon–Sat during regular class weeks (sample schedule).',
      isSample: true
    },
    {
      id: 'BUS-3',
      routeName: 'Sample Route R3: Railway Junction ↔ Campus',
      stops: ['Railway Junction Gate 2', 'Civil Lines', 'Ring Road Circle', 'Campus Main Gate'],
      morningDepartures: ['07:15 AM', '08:20 AM'],
      eveningDepartures: ['05:15 PM', '06:45 PM'],
      notes: 'Static sample route for workshop demonstration.',
      isSample: true
    }
  ];
}

function buildSeedStore() {
  return {
    users: buildSeedUsers(),
    tickets: buildSeedTickets(),
    facilities: buildSeedFacilities(),
    sportsEquipment: buildSeedSportsEquipment(),
    libraryRequests: buildSeedLibraryRequests(),
    notices: buildSeedNotices(),
    lostFound: buildSeedLostFound(),
    busRoutes: buildSeedBusRoutes()
  };
}

function ensureStore() {
  const filePath = getDataFile();
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(getUploadsDir(), { recursive: true });

  if (!fs.existsSync(filePath)) {
    const initial = buildSeedStore();
    fs.writeFileSync(filePath, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }

  let parsed;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    parsed = JSON.parse(raw);
  } catch {
    parsed = {};
  }

  let changed = false;
  const defaults = buildSeedStore();

  // Non-destructive backfill for any missing collections
  for (const key of Object.keys(defaults)) {
    if (!Array.isArray(parsed[key])) {
      parsed[key] = defaults[key];
      changed = true;
    }
  }

  // Ensure existing tickets have required fields without overwriting user data
  if (Array.isArray(parsed.tickets)) {
    for (const t of parsed.tickets) {
      if (t.evidence === undefined) {
        t.evidence = null;
        changed = true;
      }
      if (t.reporterPhone === undefined) {
        t.reporterPhone = '';
        changed = true;
      }
      if (!Array.isArray(t.history)) {
        t.history = [];
        changed = true;
      }
    }
  }

  if (changed) {
    fs.writeFileSync(filePath, JSON.stringify(parsed, null, 2), 'utf8');
  }
  return parsed;
}

function saveStore(store) {
  const filePath = getDataFile();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf8');
}

function resetStore() {
  const fresh = buildSeedStore();
  saveStore(fresh);
  return fresh;
}

// --- Users & Auth helpers ---

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    department: user.department || '',
    isDemoAccount: Boolean(user.isDemoAccount),
    createdAt: user.createdAt
  };
}

function getUserById(id) {
  const store = ensureStore();
  return store.users.find((u) => u.id === id) || null;
}

function getUserByEmail(email) {
  const store = ensureStore();
  const normalized = String(email || '').trim().toLowerCase();
  return store.users.find((u) => u.email.toLowerCase() === normalized) || null;
}

function authenticateUser(email, password, expectedRole) {
  const user = getUserByEmail(email);
  if (!user) return null;
  if (expectedRole && user.role !== expectedRole) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;
  return sanitizeUser(user);
}

function registerStudent({ name, email, phone = '', password }) {
  const store = ensureStore();
  const normalizedEmail = String(email).trim().toLowerCase();
  if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    const err = new Error('An account with this institutional email already exists.');
    err.statusCode = 409;
    throw err;
  }

  const nextNum = store.users.length + 1;
  const user = {
    id: `USR-STU-${Date.now().toString().slice(-4)}-${nextNum}`,
    name: String(name).trim(),
    email: normalizedEmail,
    phone: String(phone || '').trim(),
    role: 'student', // Always student on public registration
    department: 'Student',
    passwordHash: hashPassword(password),
    isDemoAccount: false,
    createdAt: new Date().toISOString()
  };

  store.users.push(user);
  saveStore(store);
  return sanitizeUser(user);
}

function updateUserProfile(userId, { name, phone }) {
  const store = ensureStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;
  if (name !== undefined && String(name).trim()) {
    user.name = String(name).trim();
  }
  if (phone !== undefined) {
    user.phone = String(phone).trim();
  }
  saveStore(store);
  return sanitizeUser(user);
}

// --- Tickets ---

function nextSequentialId(items, prefix, startAt = 101) {
  let max = startAt - 1;
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  for (const item of items) {
    const m = re.exec(String(item.id || ''));
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `${prefix}-${max + 1}`;
}

function sortTickets(tickets) {
  return [...tickets].sort((a, b) => {
    const sa = STATUS_ORDER[a.status] ?? 9;
    const sb = STATUS_ORDER[b.status] ?? 9;
    if (sa !== sb) return sa - sb;
    const pa = PRIORITY_ORDER[a.priority] ?? 9;
    const pb = PRIORITY_ORDER[b.priority] ?? 9;
    if (pa !== pb) return pa - pb;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function formatTicketForResponse(ticket) {
  const evidence = ticket.evidence
    ? {
        originalName: ticket.evidence.originalName,
        mimeType: ticket.evidence.mimeType,
        sizeBytes: ticket.evidence.sizeBytes,
        url: `/api/tickets/${encodeURIComponent(ticket.id)}/evidence`
      }
    : null;
  return {
    ...ticket,
    evidence
  };
}

function listTicketsForUser(user, filters = {}) {
  const store = ensureStore();
  let list = store.tickets;

  // Strict authorization scoping: students ONLY see their own tickets
  if (!user) return [];
  if (user.role !== 'staff') {
    const emailLower = user.email.toLowerCase();
    list = list.filter((t) => String(t.reporterEmail || '').toLowerCase() === emailLower);
  }

  if (filters.category && filters.category !== 'All') {
    list = list.filter((t) => t.category === filters.category);
  }
  if (filters.priority && filters.priority !== 'All') {
    list = list.filter((t) => t.priority === filters.priority);
  }
  if (filters.status && filters.status !== 'All') {
    list = list.filter((t) => t.status === filters.status);
  }
  if (filters.q) {
    const q = String(filters.q).trim().toLowerCase();
    list = list.filter((t) =>
      [t.id, t.title, t.description, t.location, t.category, t.aiSummary, t.reporterName]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }

  return sortTickets(list).map(formatTicketForResponse);
}

function getTicketByIdAuthorized(id, user) {
  if (!user) return { error: 'unauthorized', ticket: null };
  const store = ensureStore();
  const ticket = store.tickets.find((t) => t.id.toUpperCase() === String(id || '').trim().toUpperCase());
  if (!ticket) return { error: 'not_found', ticket: null };

  if (user.role !== 'staff') {
    const isOwner =
      String(ticket.reporterEmail || '').toLowerCase() === String(user.email || '').toLowerCase();
    if (!isOwner) {
      return { error: 'forbidden', ticket: null };
    }
  }

  return { error: null, ticket: formatTicketForResponse(ticket), rawTicket: ticket };
}

function createTicket(payload, user) {
  const store = ensureStore();
  const now = new Date().toISOString();
  const id = nextSequentialId(store.tickets, 'CAMP', 101);

  const reporterName = user ? user.name : payload.reporterName;
  const reporterEmail = user ? user.email : payload.reporterEmail;
  const reporterPhone = payload.reporterPhone !== undefined ? payload.reporterPhone : user?.phone || '';

  const ticket = {
    id,
    title: String(payload.title).trim(),
    description: String(payload.description).trim(),
    location: String(payload.location).trim(),
    reporterName: String(reporterName || 'Campus Student').trim(),
    reporterEmail: String(reporterEmail).trim().toLowerCase(),
    reporterPhone: String(reporterPhone || '').trim(),
    category: payload.category,
    priority: payload.priority,
    status: 'Open',
    aiSummary: payload.aiSummary,
    suggestedAction: payload.suggestedAction,
    triageMode: payload.triageMode || 'smart-fallback',
    staffNote: '',
    evidence: payload.evidence || null,
    createdAt: now,
    updatedAt: now,
    history: [
      {
        at: now,
        actor: `${String(reporterName || 'Student').trim()} (${user?.role === 'staff' ? 'Staff' : 'Student'})`,
        action: `Ticket submitted & auto-triaged to ${payload.category} (${payload.priority}).`
      }
    ]
  };

  store.tickets.push(ticket);
  saveStore(store);
  return formatTicketForResponse(ticket);
}

function updateTicketByStaff(id, updates, staffUser) {
  const store = ensureStore();
  const ticket = store.tickets.find((t) => t.id.toUpperCase() === String(id || '').trim().toUpperCase());
  if (!ticket) return null;

  const changes = [];
  if (updates.status && STATUSES.includes(updates.status) && updates.status !== ticket.status) {
    changes.push(`Status changed to ${updates.status}`);
    ticket.status = updates.status;
  }
  if (updates.priority && updates.priority !== ticket.priority) {
    changes.push(`Priority updated to ${updates.priority}`);
    ticket.priority = updates.priority;
  }
  if (updates.category && updates.category !== ticket.category) {
    changes.push(`Department reassigned to ${updates.category}`);
    ticket.category = updates.category;
  }
  if (updates.staffNote !== undefined && String(updates.staffNote).trim() !== ticket.staffNote) {
    ticket.staffNote = String(updates.staffNote).trim();
    if (ticket.staffNote) {
      changes.push(`Note: ${ticket.staffNote}`);
    }
  }

  ticket.updatedAt = new Date().toISOString();
  if (changes.length > 0) {
    ticket.history.push({
      at: ticket.updatedAt,
      actor: `${staffUser.name} (Staff)`,
      action: changes.join(' — ')
    });
  }

  saveStore(store);
  return formatTicketForResponse(ticket);
}

// --- Facilities ---

function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[-_]/g, '');
}

function listFacilities(q = '') {
  const store = ensureStore();
  if (!q || !String(q).trim()) return store.facilities;
  const needle = normalizeSearchText(q.trim());
  const rawNeedle = String(q).trim().toLowerCase();
  return store.facilities.filter((f) => {
    const haystack = [f.name, f.category, f.location, f.contactPerson, ...(f.handles || [])].join(' ');
    return normalizeSearchText(haystack).includes(needle) || haystack.toLowerCase().includes(rawNeedle);
  });
}

function updateFacilityByStaff(id, updates) {
  const store = ensureStore();
  const fac = store.facilities.find((f) => f.id === id);
  if (!fac) return null;
  if (updates.contactPerson !== undefined) fac.contactPerson = String(updates.contactPerson).trim();
  if (updates.contactInfo !== undefined) fac.contactInfo = String(updates.contactInfo).trim();
  if (updates.hours !== undefined) fac.hours = String(updates.hours).trim();
  if (updates.location !== undefined) fac.location = String(updates.location).trim();
  saveStore(store);
  return fac;
}

// --- Sports Equipment ---

function listSportsEquipment({ q = '', status = 'All' } = {}) {
  const store = ensureStore();
  let items = store.sportsEquipment;
  if (status && status !== 'All') {
    items = items.filter((s) => s.status === status);
  }
  if (q && String(q).trim()) {
    const needle = String(q).trim().toLowerCase();
    items = items.filter((s) =>
      [s.id, s.name, s.category, s.counter, s.borrower].join(' ').toLowerCase().includes(needle)
    );
  }
  return items;
}

function updateSportsEquipmentStatus(id, { status, borrower = '' }) {
  const store = ensureStore();
  const item = store.sportsEquipment.find((s) => s.id.toUpperCase() === String(id || '').trim().toUpperCase());
  if (!item) return null;
  item.status = status === 'Issued' ? 'Issued' : 'Available';
  item.borrower = item.status === 'Issued' ? String(borrower || 'Campus Student').trim() : '';
  item.updatedAt = new Date().toISOString();
  saveStore(store);
  return item;
}

// --- Library Desk ---

function listLibraryRequestsForUser(user, { q = '', type = 'All', status = 'All' } = {}) {
  if (!user) return [];
  const store = ensureStore();
  let list = store.libraryRequests;

  if (user.role !== 'staff') {
    const emailLower = user.email.toLowerCase();
    list = list.filter((r) => String(r.studentEmail || '').toLowerCase() === emailLower);
  }

  if (type && type !== 'All') {
    list = list.filter((r) => r.requestType === type);
  }
  if (status && status !== 'All') {
    list = list.filter((r) => r.status === status);
  }
  if (q && String(q).trim()) {
    const needle = String(q).trim().toLowerCase();
    list = list.filter((r) =>
      [r.id, r.bookTitle, r.bookCode, r.studentName, r.studentEmail, r.status]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    );
  }

  return [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function createLibraryRequest(payload, user) {
  const store = ensureStore();
  const now = new Date().toISOString();
  const id = nextSequentialId(store.libraryRequests, 'LIB', 101);

  const reqItem = {
    id,
    requestType: payload.requestType === 'Book Return' ? 'Book Return' : 'Book Renewal',
    bookTitle: String(payload.bookTitle).trim(),
    bookCode: String(payload.bookCode || '').trim(),
    studentName: user.name,
    studentEmail: user.email.toLowerCase(),
    notes: String(payload.notes || '').trim(),
    status: 'Pending',
    librarianNote: '',
    createdAt: now,
    updatedAt: now,
    isSample: false,
    history: [
      {
        at: now,
        actor: user.name,
        action: `Submitted ${payload.requestType === 'Book Return' ? 'Book Return' : 'Book Renewal'} request.`
      }
    ]
  };

  store.libraryRequests.push(reqItem);
  saveStore(store);
  return reqItem;
}

function updateLibraryRequestByStaff(id, { status, librarianNote }, staffUser) {
  const store = ensureStore();
  const reqItem = store.libraryRequests.find(
    (r) => r.id.toUpperCase() === String(id || '').trim().toUpperCase()
  );
  if (!reqItem) return null;

  const allowed = ['Pending', 'Approved', 'Completed', 'Rejected'];
  const changes = [];
  if (status && allowed.includes(status) && status !== reqItem.status) {
    reqItem.status = status;
    changes.push(`Marked ${status}`);
  }
  if (librarianNote !== undefined && String(librarianNote).trim() !== reqItem.librarianNote) {
    reqItem.librarianNote = String(librarianNote).trim();
    if (reqItem.librarianNote) changes.push(reqItem.librarianNote);
  }
  reqItem.updatedAt = new Date().toISOString();
  if (changes.length > 0) {
    reqItem.history.push({
      at: reqItem.updatedAt,
      actor: `${staffUser.name} (Staff)`,
      action: changes.join(' — ')
    });
  }
  saveStore(store);
  return reqItem;
}

// --- Notices ---

function listNotices({ q = '', category = 'All' } = {}) {
  const store = ensureStore();
  let list = store.notices;
  if (category && category !== 'All') {
    list = list.filter((n) => n.category === category);
  }
  if (q && String(q).trim()) {
    const needle = String(q).trim().toLowerCase();
    list = list.filter((n) =>
      [n.title, n.description, n.category, n.postedBy].join(' ').toLowerCase().includes(needle)
    );
  }
  return [...list].sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime());
}

function createNotice({ title, date, category, description }, staffUser) {
  const store = ensureStore();
  const id = nextSequentialId(store.notices, 'NOT', 101);
  const notice = {
    id,
    title: String(title).trim(),
    date: String(date || new Date().toISOString().slice(0, 10)).trim(),
    category: String(category || 'General').trim(),
    description: String(description).trim(),
    postedBy: `${staffUser.name} (Staff)`,
    isSample: false,
    createdAt: new Date().toISOString()
  };
  store.notices.push(notice);
  saveStore(store);
  return notice;
}

// --- Lost & Found (privacy-preserving masking on public read) ---

function maskEmail(email) {
  if (!email || !email.includes('@')) return 'Campus Member';
  const [local, domain] = email.split('@');
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}

function formatLostFoundForViewer(item, user) {
  const isStaffOrOwner =
    user &&
    (user.role === 'staff' ||
      String(user.email || '').toLowerCase() === String(item.reporterEmail || '').toLowerCase());

  return {
    id: item.id,
    type: item.type,
    itemName: item.itemName,
    location: item.location,
    date: item.date,
    description: item.description,
    status: item.status,
    reporterLabel: isStaffOrOwner ? item.reporterName : maskEmail(item.reporterEmail),
    reporterEmail: isStaffOrOwner ? item.reporterEmail : undefined,
    isOwner: Boolean(
      user && String(user.email || '').toLowerCase() === String(item.reporterEmail || '').toLowerCase()
    ),
    isSample: Boolean(item.isSample),
    createdAt: item.createdAt
  };
}

function listLostFound(user, { q = '', type = 'All', status = 'All' } = {}) {
  const store = ensureStore();
  let list = store.lostFound;
  if (type && type !== 'All') list = list.filter((i) => i.type === type);
  if (status && status !== 'All') list = list.filter((i) => i.status === status);
  if (q && String(q).trim()) {
    const needle = String(q).trim().toLowerCase();
    list = list.filter((i) =>
      [i.id, i.itemName, i.location, i.description, i.type].join(' ').toLowerCase().includes(needle)
    );
  }
  return [...list]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((item) => formatLostFoundForViewer(item, user));
}

function createLostFound({ type, itemName, location, date, description }, user) {
  const store = ensureStore();
  const id = nextSequentialId(store.lostFound, 'LF', 101);
  const entry = {
    id,
    type: type === 'Found' ? 'Found' : 'Lost',
    itemName: String(itemName).trim(),
    location: String(location).trim(),
    date: String(date || new Date().toISOString().slice(0, 10)).trim(),
    description: String(description).trim(),
    status: 'Unclaimed',
    reporterName: user.name,
    reporterEmail: user.email.toLowerCase(),
    isSample: false,
    createdAt: new Date().toISOString()
  };
  store.lostFound.push(entry);
  saveStore(store);
  return formatLostFoundForViewer(entry, user);
}

function updateLostFoundStatus(id, status, user) {
  const store = ensureStore();
  const item = store.lostFound.find((i) => i.id.toUpperCase() === String(id || '').trim().toUpperCase());
  if (!item) return { error: 'not_found', item: null };

  const isStaff = user.role === 'staff';
  const isOwner = String(item.reporterEmail || '').toLowerCase() === String(user.email || '').toLowerCase();
  if (!isStaff && !isOwner) {
    return { error: 'forbidden', item: null };
  }

  item.status = status === 'Claimed' ? 'Claimed' : 'Unclaimed';
  saveStore(store);
  return { error: null, item: formatLostFoundForViewer(item, user) };
}

// --- Bus & Routes ---

function listBusRoutes() {
  const store = ensureStore();
  return store.busRoutes;
}

// --- Aggregate Portal Summary (NO personal data) ---

function getPortalSummary() {
  const store = ensureStore();
  const activeTickets = store.tickets.filter((t) => t.status === 'Open' || t.status === 'In Progress').length;
  const urgentTickets = store.tickets.filter(
    (t) => (t.priority === 'Urgent' || t.priority === 'High') && t.status !== 'Resolved' && t.status !== 'Closed'
  ).length;
  const availableGear = store.sportsEquipment.filter((s) => s.status === 'Available').length;
  const unclaimedLostFound = store.lostFound.filter((i) => i.status === 'Unclaimed').length;
  const pendingLibrary = store.libraryRequests.filter((r) => r.status === 'Pending').length;

  return {
    activeHelpdeskCount: activeTickets,
    urgentHelpdeskCount: urgentTickets,
    totalHelpdeskCount: store.tickets.length,
    noticesCount: store.notices.length,
    unclaimedLostFoundCount: unclaimedLostFound,
    availableSportsCount: availableGear,
    totalSportsCount: store.sportsEquipment.length,
    pendingLibraryCount: pendingLibrary
  };
}

module.exports = {
  STATUSES,
  getDataFile,
  getDataDir,
  getUploadsDir,
  ensureStore,
  resetStore,
  getUserById,
  getUserByEmail,
  authenticateUser,
  registerStudent,
  updateUserProfile,
  listTicketsForUser,
  getTicketByIdAuthorized,
  createTicket,
  updateTicketByStaff,
  listFacilities,
  updateFacilityByStaff,
  listSportsEquipment,
  updateSportsEquipmentStatus,
  listLibraryRequestsForUser,
  createLibraryRequest,
  updateLibraryRequestByStaff,
  listNotices,
  createNotice,
  listLostFound,
  createLostFound,
  updateLostFoundStatus,
  listBusRoutes,
  getPortalSummary
};
