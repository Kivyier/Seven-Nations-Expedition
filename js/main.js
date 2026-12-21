/* ==========================================================================
   Seven Nations Expedition: single script bundle (js/main.js)
   Order: data layer, UI helpers and router, site script, live availability,
   then customer portal and director dashboard modules.
   ========================================================================== */

/* ---- sne-data.js ---- */
/* ==========================================================================
   Seven Nations Expedition: Data Layer (sne-data.js)

   One API surface, two transports:
   - Remote: REST calls to window.SNE_API_BASE + "/api/...". Set this to a
     real backend URL to go live. The server must hash passwords, enforce the
     same rules, and use HttpOnly session cookies.
   - Local (default): the same routes run against a seeded database kept in
     localStorage, so the portal and dashboard work with no server.

   Load order: sne-data.js -> sne-ui.js -> page script.
   ========================================================================== */
(function (root) {
  'use strict';

  const CONFIG = {
    apiBase: root.SNE_API_BASE || null,
    dbKey: 'sne_db_v1',
    sessionKey: 'sne_session_v1',
    dbVersion: 1,
    childRate: 0.75,
    deposit: 5000,
    maxTravelers: 20,
    balanceDeadlineDays: 30,
    passengerLockDays: 7,
    timeZone: 'Asia/Manila'
  };

  const ADDONS = {
    'airport':          { label: 'Airport transfers',           price: 600 },
    'extra-night':      { label: 'Extra night stay',            price: 1900 },
    'single-occupancy': { label: 'Single-occupancy supplement', price: 1500 }
  };

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PH_MOBILE_RE = /^(\+63|0)9\d{9}$/;
  const PHONE_RE = /^\+?[0-9 ()-]{7,20}$/;
  const ID_RE = /^[A-Za-z0-9-]{4,30}$/;
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  /* ------------------------------------------------------------------------
     Seed data (mirrors the packages and departures on the public site)
     ------------------------------------------------------------------------ */
  const PACKAGES_SEED = [
    { code: 'MOND-01', slug: 'mondstadt', nation: 'Mondstadt', name: 'The City of Freedom Expedition',               dur: '3D2N', base: 12500, peak: 15600, active: true },
    { code: 'LIYU-02', slug: 'liyue',     nation: 'Liyue',     name: 'The Harbor of Stone and Commerce',             dur: '4D3N', base: 15000, peak: 18800, active: true },
    { code: 'INAZ-03', slug: 'inazuma',   nation: 'Inazuma',   name: 'The Realm of Eternal Thunder',                 dur: '4D3N', base: 18000, peak: 22500, active: true },
    { code: 'SUME-04', slug: 'sumeru',    nation: 'Sumeru',    name: 'The City of Wisdom & Rainforest Retreat',      dur: '3D2N', base: 14000, peak: 17500, active: true },
    { code: 'FONT-05', slug: 'fontaine',  nation: 'Fontaine',  name: 'The Capital of Justice, Steam, and Aquanics',  dur: '5D4N', base: 20000, peak: 25000, active: true },
    { code: 'NATL-06', slug: 'natlan',    nation: 'Natlan',    name: 'The Land of Ash, Hot Springs, and Valor',      dur: '4D3N', base: 16500, peak: 20600, active: true },
    { code: 'SNEZ-07', slug: 'snezhnaya', nation: 'Snezhnaya', name: 'The Eternal White Tundra',                     dur: '5D4N', base: 22000, peak: 27500, active: true }
  ];

  const DEPARTURE_SEED = [
    { date: '2026-11-07', season: 'Regular', capacity: 12 },
    { date: '2026-11-21', season: 'Regular', capacity: 5 },
    { date: '2026-12-19', season: 'Peak',    capacity: 2 },
    { date: '2027-01-09', season: 'Regular', capacity: 12 },
    { date: '2027-02-06', season: 'Regular', capacity: 8 },
    { date: '2027-03-06', season: 'Regular', capacity: 5 }
  ];

  const USERS_SEED = [
    { id: 'u_demo',  name: 'Demo Traveler',  email: 'traveler@example.com',       password: 'Travel2026', phone: '+639171234567' },
    { id: 'u_maria', name: 'Maria Santos',   email: 'maria.santos@example.com',   password: 'Santos2026', phone: '+639181112233' },
    { id: 'u_juan',  name: 'Juan Dela Cruz', email: 'juan.delacruz@example.com',  password: 'Delacruz2026', phone: '+639195556677' },
    { id: 'u_aiko',  name: 'Aiko Tanaka',    email: 'aiko.tanaka@example.com',    password: 'Tanaka2026', phone: '+639204448899' }
  ];

  const DIRECTORS_SEED = [
    { id: 'd_1', name: 'Expedition Director', email: 'director@sevennations.test', password: 'Director2026' }
  ];

  const BOOKINGS_SEED = [
    { ref: 'BT-1987', userId: 'u_demo',  slotId: 'MOND-01_2027-01-09', adults: 2, children: 0, infants: 0, addons: [],                 status: 'confirmed', paymentStatus: 'deposit',  created: '2026-11-30T09:00:00+08:00' },
    { ref: 'BT-1610', userId: 'u_demo',  slotId: 'LIYU-02_2027-02-06', adults: 1, children: 1, infants: 0, addons: ['airport'],        status: 'pending',   paymentStatus: 'unpaid',   created: '2026-12-02T14:20:00+08:00' },
    { ref: 'BT-2044', userId: 'u_maria', slotId: 'INAZ-03_2027-01-09', adults: 2, children: 0, infants: 1, addons: ['extra-night'],    status: 'confirmed', paymentStatus: 'paid',     created: '2026-12-04T10:05:00+08:00' },
    { ref: 'BT-2051', userId: 'u_juan',  slotId: 'SNEZ-07_2027-03-06', adults: 1, children: 0, infants: 0, addons: [],                 status: 'pending',   paymentStatus: 'deposit',  created: '2026-12-08T16:45:00+08:00' },
    { ref: 'BT-2060', userId: 'u_aiko',  slotId: 'FONT-05_2026-12-19', adults: 2, children: 0, infants: 0, addons: ['single-occupancy'], status: 'cancelled', paymentStatus: 'refunded', created: '2026-11-15T11:30:00+08:00' },
    { ref: 'BT-2071', userId: 'u_aiko',  slotId: 'NATL-06_2026-12-19', adults: 2, children: 0, infants: 0, addons: [],                 status: 'confirmed', paymentStatus: 'paid',     created: '2026-11-22T08:15:00+08:00' }
  ];

  /* ------------------------------------------------------------------------
     Errors, IDs, time helpers
     ------------------------------------------------------------------------ */
  class ApiError extends Error {
    constructor(status, message, field) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.field = field || null;
    }
  }

  function fail(status, message, field) { throw new ApiError(status, message, field); }

  function clone(value) {
    return value === undefined ? null : JSON.parse(JSON.stringify(value));
  }

  function newId(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function todayIso() {
    return new Date().toLocaleDateString('en-CA', { timeZone: CONFIG.timeZone });
  }

  /* Deadline = the departure's Manila midnight minus N days. */
  function deadlineFor(dateIso, daysBefore) {
    const midnight = Date.parse(dateIso + 'T00:00:00+08:00');
    return new Date(midnight - daysBefore * 864e5).toISOString();
  }

  function compactDate(dateIso) {
    return dateIso.replace(/-/g, '');
  }

  /* ------------------------------------------------------------------------
     Storage (localStorage with an in-memory fallback for private modes)
     ------------------------------------------------------------------------ */
  const memory = {};
  const storage = {
    get(key) {
      try { return root.localStorage.getItem(key); } catch (_) { return memory[key] ?? null; }
    },
    set(key, value) {
      try { root.localStorage.setItem(key, value); } catch (_) { memory[key] = value; }
    },
    remove(key) {
      try { root.localStorage.removeItem(key); } catch (_) { delete memory[key]; }
    }
  };

  function seedDb() {
    const packages = clone(PACKAGES_SEED);
    const slots = [];
    packages.forEach((p) => {
      DEPARTURE_SEED.forEach((d) => {
        slots.push({ id: p.code + '_' + d.date, packageCode: p.code, date: d.date, season: d.season, capacity: d.capacity, active: true });
      });
    });

    const db = {
      version: CONFIG.dbVersion,
      packages,
      slots,
      users: clone(USERS_SEED).map((u) => ({ ...u, createdAt: '2026-10-01T00:00:00+08:00' })),
      directors: clone(DIRECTORS_SEED),
      bookings: [],
      passengers: []
    };

    BOOKINGS_SEED.forEach((sb) => {
      const slot = db.slots.find((s) => s.id === sb.slotId);
      const pkg = db.packages.find((p) => p.code === slot.packageCode);
      const user = db.users.find((u) => u.id === sb.userId);
      const q = quote(pkg, slot.season, sb.adults, sb.children, sb.addons);
      const booking = {
        ref: sb.ref,
        invoice: 'INV-' + compactDate(slot.date) + '-' + sb.ref.slice(3),
        userId: sb.userId,
        packageCode: pkg.code,
        slotId: slot.id,
        adults: sb.adults,
        children: sb.children,
        infants: sb.infants,
        addons: q.addons,
        total: q.total,
        status: sb.status,
        paymentStatus: sb.paymentStatus,
        createdAt: sb.created
      };
      db.bookings.push(booking);
      makePassengers(db, booking, [splitName(user.name)]);
    });

    return db;
  }

  function loadDb() {
    let db = null;
    try { db = JSON.parse(storage.get(CONFIG.dbKey) || 'null'); } catch (_) { db = null; }
    if (!db || db.version !== CONFIG.dbVersion) {
      db = seedDb();
      storage.set(CONFIG.dbKey, JSON.stringify(db));
    }
    return db;
  }

  function saveDb(db) {
    storage.set(CONFIG.dbKey, JSON.stringify(db));
  }

  function readSession() {
    try { return JSON.parse(storage.get(CONFIG.sessionKey) || 'null'); } catch (_) { return null; }
  }

  function writeSession(session) {
    storage.set(CONFIG.sessionKey, JSON.stringify(session));
  }

  function clearSession() {
    storage.remove(CONFIG.sessionKey);
  }

  /* ------------------------------------------------------------------------
     Domain rules (shared by the local router; a real server must match them)
     ------------------------------------------------------------------------ */
  function priceFor(pkg, season) {
    return season === 'Peak' ? pkg.peak : pkg.base;
  }

  function quote(pkg, season, adults, children, addonCodes, tierPrice) {
    const fare = priceFor(pkg, season) + (tierPrice || 0);
    const addons = (addonCodes || []).map((code) => ({ code, label: ADDONS[code].label, price: ADDONS[code].price }));
    const addonTotal = addons.reduce((sum, a) => sum + a.price, 0);
    const childTotal = Math.round(children * fare * CONFIG.childRate);
    return { fare, addons, total: adults * fare + childTotal + addonTotal };
  }

  function amountPaidFor(booking) {
    if (booking.paymentStatus === 'deposit') return Math.min(CONFIG.deposit, booking.total);
    if (booking.paymentStatus === 'paid') return booking.total;
    return 0;
  }

  const NAME_CHARS_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/;

  /* "Juan Dela Cruz" -> { firstName: "Juan", lastName: "Dela Cruz" } */
  function splitName(full) {
    const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
    return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
  }

  function joinName(firstName, lastName) {
    return [firstName, lastName].filter(Boolean).join(' ');
  }

  function checkPersonName(value, label, field) {
    const v = cleanText(value, 2, 40, label, field);
    if (!NAME_CHARS_RE.test(v)) fail(422, label + ' should use letters only.', field);
    return v;
  }

  function makePassengers(db, booking, people) {
    const types = [];
    for (let i = 0; i < booking.adults; i++) types.push('adult');
    for (let i = 0; i < booking.children; i++) types.push('child');
    for (let i = 0; i < booking.infants; i++) types.push('infant');
    types.forEach((type, i) => {
      const person = people && people[i] || {};
      db.passengers.push({
        id: 'p_' + booking.ref + '_' + (i + 1),
        bookingRef: booking.ref,
        type,
        firstName: person.firstName || '',
        lastName: person.lastName || '',
        name: joinName(person.firstName, person.lastName),
        dob: person.dob || '',
        idNumber: person.idNumber || '',
        emergencyName: person.emergencyName || '',
        emergencyPhone: person.emergencyPhone || '',
        diet: person.diet || '',
        verificationStatus: 'pending',
        verificationNote: '',
        reviewedAt: null,
        reviewedBy: null
      });
    });
  }

  function slotView(db, slot) {
    const pkg = db.packages.find((p) => p.code === slot.packageCode) || {};
    const live = db.bookings.filter((b) => b.slotId === slot.id && b.status !== 'cancelled');
    const booked = live.reduce((n, b) => n + b.adults + b.children, 0);
    const remaining = Math.max(0, slot.capacity - booked);
    const isPast = slot.date < todayIso();
    return {
      ...slot,
      nation: pkg.nation,
      packageName: pkg.name,
      packageActive: Boolean(pkg.active),
      fare: priceFor(pkg, slot.season),
      booked,
      remaining,
      bookingsCount: db.bookings.filter((b) => b.slotId === slot.id).length,
      isPast,
      bookable: Boolean(pkg.active && slot.active && !isPast && remaining > 0)
    };
  }

  function bookingView(db, b, withPassengers) {
    const pkg = db.packages.find((p) => p.code === b.packageCode) || {};
    const slot = db.slots.find((s) => s.id === b.slotId) || {};
    const user = db.users.find((u) => u.id === b.userId) || {};
    const paid = amountPaidFor(b);
    const view = {
      ref: b.ref,
      invoice: b.invoice,
      userId: b.userId,
      customerName: user.name || '',
      customerEmail: user.email || '',
      packageCode: b.packageCode,
      packageName: pkg.name || '',
      nation: pkg.nation || '',
      duration: pkg.dur || '',
      slotId: b.slotId,
      departureDate: slot.date || '',
      season: slot.season || '',
      adults: b.adults,
      children: b.children,
      infants: b.infants,
      addons: b.addons,
      total: b.total,
      amountPaid: paid,
      balance: b.total - paid,
      status: b.status,
      paymentStatus: b.paymentStatus,
      tier: b.tier || 'standard',
      paymentRequest: b.paymentRequest && b.paymentRequest.status === 'pending' ? b.paymentRequest : null,
      createdAt: b.createdAt,
      deadlines: {
        balanceDue: slot.date ? deadlineFor(slot.date, CONFIG.balanceDeadlineDays) : null,
        passengerLockAt: slot.date ? deadlineFor(slot.date, CONFIG.passengerLockDays) : null
      }
    };
    if (withPassengers) {
      view.passengers = db.passengers.filter((p) => p.bookingRef === b.ref).map((p) => ({ ...p }));
    }
    return view;
  }

  function passengersOpenFor(db, booking) {
    const slot = db.slots.find((s) => s.id === booking.slotId);
    if (!slot || booking.status === 'cancelled') return false;
    return Date.now() < Date.parse(deadlineFor(slot.date, CONFIG.passengerLockDays));
  }

  function generateRef(db) {
    let ref;
    do { ref = 'BT-' + String(1000 + Math.floor(Math.random() * 9000)); }
    while (db.bookings.some((b) => b.ref === ref));
    return ref;
  }

  function toCount(value, min, field) {
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > CONFIG.maxTravelers) {
      fail(422, 'Enter a whole number from ' + min + ' to ' + CONFIG.maxTravelers + '.', field);
    }
    return n;
  }

  function cleanText(value, min, max, label, field) {
    const text = String(value == null ? '' : value).trim();
    if (text.length < min || text.length > max) {
      fail(422, label + ' must be ' + min + ' to ' + max + ' characters.', field);
    }
    return text;
  }

  function requireRole(ctx, role) {
    if (!ctx.session) fail(401, 'Please log in to continue.');
    if (role && ctx.session.role !== role) fail(403, 'You do not have access to this page.');
    return ctx.session;
  }

  function publicSession(s) {
    return { role: s.role, userId: s.userId || null, name: s.name, email: s.email };
  }

  /* ------------------------------------------------------------------------
     Route handlers. Each receives ctx = { db, body, query, params, session }.
     Mutating handlers set ctx.dirty = true; auth handlers set ctx.setSession.
     ------------------------------------------------------------------------ */
  const handlers = {};

  handlers.register = (ctx) => {
    const legacy = splitName(ctx.body.name);
    const firstName = checkPersonName(ctx.body.firstName !== undefined ? ctx.body.firstName : legacy.firstName, 'First name', 'firstName');
    const lastName = checkPersonName(ctx.body.lastName !== undefined ? ctx.body.lastName : legacy.lastName, 'Last name', 'lastName');
    const name = joinName(firstName, lastName);
    const email = String(ctx.body.email || '').trim().toLowerCase();
    const password = String(ctx.body.password || '');
    const phone = String(ctx.body.phone || '').replace(/[\s-]/g, '');

    if (!EMAIL_RE.test(email)) fail(422, 'Enter a valid email address.', 'email');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      fail(422, 'Password needs at least 8 characters, including a letter and a number.', 'password');
    }
    if (phone && !PH_MOBILE_RE.test(phone)) {
      fail(422, 'Enter a valid Philippine mobile number, for example 0917 123 4567.', 'phone');
    }
    if (ctx.db.users.some((u) => u.email === email) || ctx.db.directors.some((d) => d.email === email)) {
      fail(409, 'An account with this email already exists. Try logging in instead.', 'email');
    }

    const user = { id: newId('u'), firstName, lastName, name, email, password, phone, createdAt: new Date().toISOString() };
    ctx.db.users.push(user);
    ctx.dirty = true;
    ctx.setSession = { role: 'customer', userId: user.id, name: user.name, email: user.email };
    return publicSession(ctx.setSession);
  };

  handlers.login = (ctx) => {
    const email = String(ctx.body.email || '').trim().toLowerCase();
    const password = String(ctx.body.password || '');
    const role = ctx.body.role === 'director' ? 'director' : 'customer';
    const pool = role === 'director' ? ctx.db.directors : ctx.db.users;
    const account = pool.find((a) => a.email === email && a.password === password);
    if (!account) fail(401, 'No account matches those details for this portal.');
    ctx.setSession = { role, userId: account.id, name: account.name, email: account.email };
    return publicSession(ctx.setSession);
  };

  handlers.logout = (ctx) => {
    ctx.setSession = null;
    return { ok: true };
  };

  handlers.session = (ctx) => (ctx.session ? publicSession(ctx.session) : null);

  handlers.profile = (ctx) => {
    const session = requireRole(ctx, 'customer');
    const user = ctx.db.users.find((item) => item.id === session.userId);
    if (!user) fail(404, 'Customer profile not found.');
    return { name: user.name, email: user.email, phone: user.phone || '' };
  };

  handlers.updateProfile = (ctx) => {
    const session = requireRole(ctx, 'customer');
    const user = ctx.db.users.find((item) => item.id === session.userId);
    if (!user) fail(404, 'Customer profile not found.');

    const name = cleanText(ctx.body.name, 2, 100, 'Full name', 'name');
    if (!/^[\p{L}][\p{L} .'-]*$/u.test(name)) fail(422, 'Enter a valid full name.', 'name');
    const email = String(ctx.body.email || '').trim().toLowerCase();
    const phone = String(ctx.body.phone || '').replace(/[\s-]/g, '');
    const currentPassword = String(ctx.body.currentPassword || '');
    if (!EMAIL_RE.test(email) || email.length > 100) fail(422, 'Enter a valid email address.', 'email');
    if (phone && !PH_MOBILE_RE.test(phone)) fail(422, 'Enter a valid Philippine mobile number.', 'phone');
    if (currentPassword !== user.password) fail(401, 'Your current password is incorrect.', 'currentPassword');
    if (ctx.db.users.some((item) => item.id !== user.id && item.email === email)
      || ctx.db.directors.some((item) => item.email === email)) {
      fail(409, 'An account with this email already exists.', 'email');
    }

    const parts = splitName(name);
    Object.assign(user, { ...parts, name, email, phone });
    ctx.setSession = { ...session, name, email };
    ctx.dirty = true;
    return { name, email, phone };
  };

  handlers.changePassword = (ctx) => {
    const session = requireRole(ctx, 'customer');
    const user = ctx.db.users.find((item) => item.id === session.userId);
    if (!user) fail(404, 'Customer profile not found.');
    const currentPassword = String(ctx.body.currentPassword || '');
    const newPassword = String(ctx.body.newPassword || '');
    if (currentPassword !== user.password) fail(401, 'Your current password is incorrect.', 'currentPassword');
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      fail(422, 'Password needs at least 8 characters, including a letter and a number.', 'newPassword');
    }
    if (newPassword === currentPassword) fail(422, 'Choose a password different from your current one.', 'newPassword');
    user.password = newPassword;
    ctx.dirty = true;
    return { ok: true };
  };

  handlers.lookupBooking = (ctx) => {
    const reference = String(ctx.body.reference || '').trim().toUpperCase();
    const email = String(ctx.body.email || '').trim().toLowerCase();
    if (!reference || !EMAIL_RE.test(email)) fail(422, 'Enter a booking reference and valid booking email.');
    const booking = ctx.db.bookings.find((item) => item.ref.toUpperCase() === reference || item.invoice.toUpperCase() === reference);
    const customer = booking && ctx.db.users.find((item) => item.id === booking.userId);
    if (!booking || !customer || customer.email.toLowerCase() !== email) {
      fail(404, 'No booking matched those details. Check the reference and booking email.');
    }
    const view = bookingView(ctx.db, booking, false);
    return {
      ref: view.ref,
      invoice: view.invoice,
      packageName: view.packageName,
      nation: view.nation,
      departureDate: view.departureDate,
      status: view.status,
      paymentStatus: view.paymentStatus,
      total: view.total,
      amountPaid: view.amountPaid,
      balance: view.balance,
      deadlines: { balanceDue: view.deadlines.balanceDue }
    };
  };

  handlers.createInquiry = (ctx) => {
    const firstName = cleanText(ctx.body.firstName, 2, 40, 'First name', 'firstName');
    const lastName = cleanText(ctx.body.lastName, 2, 40, 'Last name', 'lastName');
    const email = String(ctx.body.email || '').trim().toLowerCase();
    const nation = String(ctx.body.nation || '').trim();
    const message = cleanText(ctx.body.message, 10, 1000, 'Message', 'message');
    if (!EMAIL_RE.test(email)) fail(422, 'Enter a valid email address.', 'email');
    if (!ctx.db.packages.some((pkg) => pkg.nation === nation)) fail(422, 'Choose a destination.', 'nation');
    if (!Array.isArray(ctx.db.inquiries)) ctx.db.inquiries = [];
    const inquiry = {
      id: newId('inq'),
      clientId: ctx.session && ctx.session.role === 'customer' ? ctx.session.userId : null,
      contactName: joinName(firstName, lastName),
      email,
      nation,
      message,
      status: 'new',
      submittedAt: new Date().toISOString()
    };
    ctx.db.inquiries.push(inquiry);
    ctx.dirty = true;
    return { id: inquiry.id, status: inquiry.status };
  };

  handlers.inquiries = (ctx) => {
    requireRole(ctx, 'director');
    return (Array.isArray(ctx.db.inquiries) ? ctx.db.inquiries : [])
      .slice()
      .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
  };

  handlers.slots = (ctx) => {
    let list = ctx.db.slots.map((s) => slotView(ctx.db, s));
    if (ctx.query.packageCode) list = list.filter((s) => s.packageCode === ctx.query.packageCode);
    if (ctx.query.upcoming === '1') list = list.filter((s) => !s.isPast);
    return list.sort((a, b) => (a.packageCode + a.date).localeCompare(b.packageCode + b.date));
  };

  handlers.packages = (ctx) => ctx.db.packages.map((p) => ({
    ...p,
    departures: ctx.db.slots.filter((s) => s.packageCode === p.code).map((s) => slotView(ctx.db, s))
  }));

  handlers.createBooking = (ctx) => {
    const session = requireRole(ctx, 'customer');
    const body = ctx.body;
    const pkg = ctx.db.packages.find((p) => p.code === body.packageCode && p.active);
    if (!pkg) fail(422, 'Choose a package to continue.', 'packageCode');

    const slot = ctx.db.slots.find((s) => s.id === body.slotId && s.packageCode === pkg.code);
    if (!slot) fail(422, 'Choose a departure date.', 'slotId');
    const view = slotView(ctx.db, slot);
    if (!view.bookable) fail(422, 'This departure is closed for booking.', 'slotId');

    const adults = toCount(body.adults, 1, 'adults');
    const children = toCount(body.children || 0, 0, 'children');
    const infants = toCount(body.infants || 0, 0, 'infants');
    if (adults + children + infants > CONFIG.maxTravelers) {
      fail(422, 'A booking can have up to ' + CONFIG.maxTravelers + ' travelers. Send an inquiry for larger groups.', 'adults');
    }
    const seatsNeeded = adults + children;
    if (seatsNeeded > view.remaining) {
      fail(409, 'Only ' + view.remaining + ' seat' + (view.remaining === 1 ? '' : 's') + ' left on this departure.', 'adults');
    }

    const addonCodes = Array.isArray(body.addons) ? body.addons : [];
    if (addonCodes.some((code) => !ADDONS[code])) fail(422, 'One of the add-ons is not available.', 'addons');

    const tierPrices = { standard: 0, comfort: 1800, premium: 3500 };
    const tier = body.tier || 'standard';
    if (!Object.prototype.hasOwnProperty.call(tierPrices, tier)) fail(422, 'Choose an available package tier.', 'tier');
    const q = quote(pkg, slot.season, adults, children, addonCodes, tierPrices[tier]);
    const plan = body.paymentPlan || 'full';
    if (!['full', 'deposit', 'split'].includes(plan)) fail(422, 'Choose a payment plan.', 'paymentPlan');
    const method = body.paymentMethod || 'gcash';
    if (!['gcash', 'maya', 'card', 'bank_transfer'].includes(method)) fail(422, 'Choose a payment method.', 'paymentMethod');
    const dueNow = plan === 'deposit' ? Math.min(CONFIG.deposit, q.total) : plan === 'split' ? Math.ceil(q.total / 3) : q.total;
    const methodNames = { gcash: 'GCash', maya: 'Maya', card: 'Card', bank_transfer: 'Bank transfer' };
    const booking = {
      ref: generateRef(ctx.db),
      invoice: null,
      userId: session.userId,
      packageCode: pkg.code,
      slotId: slot.id,
      adults,
      children,
      infants,
      tier,
      addons: q.addons,
      total: q.total,
      status: 'pending',
      paymentStatus: 'unpaid',
      paymentRequest: { method, methodName: methodNames[method], plan, amount: dueNow, status: 'pending' },
      createdAt: new Date().toISOString()
    };
    booking.invoice = 'INV-' + compactDate(slot.date) + '-' + booking.ref.slice(3);

    const people = Array.isArray(body.passengers) ? body.passengers.map((p) => {
      const legacy = splitName(p && p.name);
      return {
        firstName: String((p && p.firstName !== undefined ? p.firstName : legacy.firstName) || '').trim(),
        lastName: String((p && p.lastName !== undefined ? p.lastName : legacy.lastName) || '').trim(),
        dob: String((p && p.dob) || '').trim(),
        idNumber: String((p && p.idNumber) || '').trim(),
        emergencyName: String((p && p.emergencyName) || '').trim(),
        emergencyPhone: String((p && p.emergencyPhone) || '').trim(),
        diet: String((p && p.diet) || '').trim()
      };
    }) : [];
    if (people.length !== adults + children + infants) {
      fail(422, 'Enter details for every traveler.', 'passengers');
    }
    people.forEach((person, index) => {
      person.firstName = checkPersonName(person.firstName, 'Traveler ' + (index + 1) + ' first name', 'passengers');
      person.lastName = checkPersonName(person.lastName, 'Traveler ' + (index + 1) + ' last name', 'passengers');
      if (person.dob && (!ISO_DATE_RE.test(person.dob) || person.dob > todayIso())) {
        fail(422, 'Enter a valid date of birth that is not in the future.', 'passengers');
      }
      if (person.idNumber && !ID_RE.test(person.idNumber)) fail(422, 'Enter a valid ID or passport number.', 'passengers');
      if (person.emergencyName && !NAME_CHARS_RE.test(person.emergencyName)) fail(422, 'Enter a valid emergency contact name.', 'passengers');
      if (person.emergencyPhone && !PHONE_RE.test(person.emergencyPhone)) fail(422, 'Enter a valid emergency contact number.', 'passengers');
      if (person.diet.length > 200) fail(422, 'Keep dietary notes under 200 characters.', 'passengers');
    });
    const lead = people[0] || {};
    if (!ID_RE.test(lead.idNumber || '')) fail(422, 'Enter a valid ID or passport number.', 'idNumber');
    lead.emergencyName = checkPersonName(lead.emergencyName, 'Emergency contact name', 'emergencyName');
    if (!PHONE_RE.test(lead.emergencyPhone || '')) fail(422, 'Enter a valid emergency contact number.', 'emergencyPhone');
    if (lead.diet.length > 200) fail(422, 'Keep dietary notes under 200 characters.', 'diet');
    ctx.db.bookings.push(booking);
    makePassengers(ctx.db, booking, people);
    ctx.dirty = true;
    return bookingView(ctx.db, booking, true);
  };

  handlers.bookings = (ctx) => {
    const session = requireRole(ctx, null);
    const q = (ctx.query.q || '').trim().toLowerCase();
    let list = ctx.db.bookings;
    if (session.role === 'customer') {
      list = list.filter((b) => b.userId === session.userId);
    } else {
      if (ctx.query.status) list = list.filter((b) => b.status === ctx.query.status);
      if (ctx.query.nation) list = list.filter((b) => (ctx.db.packages.find((p) => p.code === b.packageCode) || {}).nation === ctx.query.nation);
      if (q) {
        list = list.filter((b) => {
          const v = bookingView(ctx.db, b, false);
          return [b.ref, b.invoice, v.customerName, v.customerEmail].some((s) => String(s || '').toLowerCase().includes(q));
        });
      }
    }
    return list
      .map((b) => bookingView(ctx.db, b, false))
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  };

  function findBookingForSession(ctx, ref) {
    const session = requireRole(ctx, null);
    const booking = ctx.db.bookings.find((b) => b.ref === ref);
    if (!booking) fail(404, 'Booking not found.');
    if (session.role === 'customer' && booking.userId !== session.userId) fail(404, 'Booking not found.');
    return booking;
  }

  handlers.booking = (ctx) => bookingView(ctx.db, findBookingForSession(ctx, ctx.params[0]), true);

  handlers.updateBooking = (ctx) => {
    requireRole(ctx, 'director');
    const booking = ctx.db.bookings.find((b) => b.ref === ctx.params[0]);
    if (!booking) fail(404, 'Booking not found.');
    const status = ctx.body.status;
    const paymentStatus = ctx.body.paymentStatus;
    if (status !== undefined && !['pending', 'confirmed', 'cancelled'].includes(status)) fail(422, 'Invalid booking status.', 'status');
    if (paymentStatus !== undefined && !['unpaid', 'deposit', 'paid', 'refunded'].includes(paymentStatus)) fail(422, 'Invalid payment status.', 'paymentStatus');
    if (status !== undefined) booking.status = status;
    if (paymentStatus !== undefined) {
      booking.paymentStatus = paymentStatus;
      if (booking.paymentRequest) booking.paymentRequest.status = 'rejected';
    }
    ctx.dirty = true;
    return bookingView(ctx.db, booking, false);
  };

  handlers.passengers = (ctx) => {
    requireRole(ctx, 'director');
    const q = (ctx.query.q || '').trim().toLowerCase();
    return ctx.db.passengers
      .map((p) => {
        const booking = ctx.db.bookings.find((b) => b.ref === p.bookingRef) || {};
        const slot = ctx.db.slots.find((s) => s.id === booking.slotId) || {};
        const pkg = ctx.db.packages.find((x) => x.code === booking.packageCode) || {};
        const user = ctx.db.users.find((u) => u.id === booking.userId) || {};
        return {
          ...p,
          verificationStatus: p.verificationStatus || 'pending',
          verificationNote: p.verificationNote || '',
          reviewedAt: p.reviewedAt || null,
          reviewedBy: p.reviewedBy || null,
          customerName: user.name || '',
          packageName: pkg.name || '',
          departureDate: slot.date || '',
          bookingStatus: booking.status || ''
        };
      })
      .filter((p) => !q || [p.name, p.bookingRef, p.customerName].some((s) => String(s || '').toLowerCase().includes(q)));
  };

  handlers.verifyPassenger = (ctx) => {
    const session = requireRole(ctx);
    if (!['director', 'admin'].includes(session.role)) fail(403, 'You do not have access to this page.');
    const passenger = ctx.db.passengers.find((item) => item.id === ctx.params[0]);
    if (!passenger) fail(404, 'Passenger record not found.');
    const status = String(ctx.body.status || '');
    const note = String(ctx.body.note || '').trim();
    if (!['pending', 'verified', 'needs_review'].includes(status)) fail(422, 'Choose a valid verification status.', 'status');
    if (note.length > 500) fail(422, 'Keep the review note under 500 characters.', 'note');
    if (status === 'needs_review' && !note) fail(422, 'Add a note explaining what needs correction.', 'note');
    Object.assign(passenger, {
      verificationStatus: status,
      verificationNote: note,
      reviewedAt: status === 'pending' ? null : new Date().toISOString(),
      reviewedBy: status === 'pending' ? null : session.name
    });
    ctx.dirty = true;
    return { ...passenger };
  };

  handlers.updatePassenger = (ctx) => {
    const session = requireRole(ctx, null);
    const passenger = ctx.db.passengers.find((p) => p.id === ctx.params[0]);
    const booking = passenger && ctx.db.bookings.find((b) => b.ref === passenger.bookingRef);
    if (!passenger || !booking) fail(404, 'Passenger record not found.');
    if (session.role === 'customer') {
      if (booking.userId !== session.userId) fail(404, 'Passenger record not found.');
      if (!passengersOpenFor(ctx.db, booking)) fail(409, 'Passenger details are locked within ' + CONFIG.passengerLockDays + ' days of departure. Contact the office to make changes.');
    }

    const b = ctx.body;
    const next = {
      firstName: b.firstName !== undefined ? checkPersonName(b.firstName, 'First name', 'firstName')
        : b.name !== undefined ? checkPersonName(splitName(b.name).firstName, 'First name', 'firstName')
        : (passenger.firstName || splitName(passenger.name).firstName),
      lastName: b.lastName !== undefined ? checkPersonName(b.lastName, 'Last name', 'lastName')
        : b.name !== undefined ? checkPersonName(splitName(b.name).lastName, 'Last name', 'lastName')
        : (passenger.lastName || splitName(passenger.name).lastName),
      dob: b.dob !== undefined ? String(b.dob) : passenger.dob,
      idNumber: b.idNumber !== undefined ? String(b.idNumber).trim() : passenger.idNumber,
      emergencyName: b.emergencyName !== undefined ? String(b.emergencyName).trim() : passenger.emergencyName,
      emergencyPhone: b.emergencyPhone !== undefined ? String(b.emergencyPhone).trim() : passenger.emergencyPhone,
      diet: b.diet !== undefined ? String(b.diet).trim().slice(0, 200) : passenger.diet
    };
    if (next.dob && (!ISO_DATE_RE.test(next.dob) || next.dob > todayIso())) fail(422, 'Enter a valid date of birth, not in the future.', 'dob');
    if (next.idNumber && !ID_RE.test(next.idNumber)) fail(422, 'ID or passport number should be 4 to 30 letters or digits.', 'idNumber');
    if (next.emergencyName && next.emergencyName.length > 80) fail(422, 'Emergency contact name is too long.', 'emergencyName');
    if (next.emergencyPhone && !PHONE_RE.test(next.emergencyPhone)) fail(422, 'Enter a valid emergency contact number.', 'emergencyPhone');

    Object.assign(passenger, next);
    passenger.name = joinName(passenger.firstName, passenger.lastName);
    passenger.verificationStatus = 'pending';
    passenger.verificationNote = '';
    passenger.reviewedAt = null;
    passenger.reviewedBy = null;
    ctx.dirty = true;
    return { ...passenger };
  };

  handlers.deletePassenger = (ctx) => {
    requireRole(ctx, 'director');
    const index = ctx.db.passengers.findIndex((p) => p.id === ctx.params[0]);
    if (index === -1) fail(404, 'Passenger record not found.');
    const [removed] = ctx.db.passengers.splice(index, 1);
    ctx.dirty = true;
    return { deleted: removed.id };
  };

  handlers.dashboardStats = (ctx) => {
    requireRole(ctx, 'director');
    const bookings = ctx.db.bookings;
    const active = ctx.db.packages.filter((p) => p.active && ctx.db.slots.some((s) => s.packageCode === p.code && slotView(ctx.db, s).bookable));
    return {
      totalBookings: bookings.length,
      pending: bookings.filter((b) => b.status === 'pending').length,
      confirmed: bookings.filter((b) => b.status === 'confirmed').length,
      cancelled: bookings.filter((b) => b.status === 'cancelled').length,
      activePackages: active.length,
      totalPackages: ctx.db.packages.length,
      totalRevenue: bookings.reduce((sum, b) => sum + amountPaidFor(b), 0),
      currency: 'PHP'
    };
  };

  handlers.inventory = (ctx) => {
    requireRole(ctx, 'director');
    return ctx.db.slots
      .map((s) => slotView(ctx.db, s))
      .sort((a, b) => (a.packageCode + a.date).localeCompare(b.packageCode + b.date));
  };

  handlers.createSlot = (ctx) => {
    requireRole(ctx, 'director');
    const b = ctx.body;
    const pkg = ctx.db.packages.find((p) => p.code === b.packageCode);
    if (!pkg) fail(422, 'Choose a package.', 'packageCode');
    if (!ISO_DATE_RE.test(String(b.date || ''))) fail(422, 'Choose a departure date.', 'date');
    if (b.date < todayIso()) fail(422, 'The departure date cannot be in the past.', 'date');
    if (ctx.db.slots.some((s) => s.packageCode === pkg.code && s.date === b.date)) {
      fail(409, 'A departure for this package on that date already exists.', 'date');
    }
    const season = b.season === 'Peak' ? 'Peak' : 'Regular';
    const capacity = toCount(b.capacity, 1, 'capacity');
    const slot = { id: pkg.code + '_' + b.date, packageCode: pkg.code, date: b.date, season, capacity, active: b.active !== false };
    ctx.db.slots.push(slot);
    ctx.dirty = true;
    return slotView(ctx.db, slot);
  };

  handlers.updateSlot = (ctx) => {
    requireRole(ctx, 'director');
    const slot = ctx.db.slots.find((s) => s.id === ctx.params[0]);
    if (!slot) fail(404, 'Departure not found.');
    const b = ctx.body;
    if (b.season !== undefined) slot.season = b.season === 'Peak' ? 'Peak' : 'Regular';
    if (b.capacity !== undefined) {
      const capacity = toCount(b.capacity, 1, 'capacity');
      const booked = slotView(ctx.db, slot).booked;
      if (capacity < booked) fail(409, 'Capacity cannot be lower than the ' + booked + ' seats already booked.', 'capacity');
      slot.capacity = capacity;
    }
    if (b.active !== undefined) slot.active = Boolean(b.active);
    ctx.dirty = true;
    return slotView(ctx.db, slot);
  };

  handlers.deleteSlot = (ctx) => {
    requireRole(ctx, 'director');
    const index = ctx.db.slots.findIndex((s) => s.id === ctx.params[0]);
    if (index === -1) fail(404, 'Departure not found.');
    const hasBookings = ctx.db.bookings.some((b) => b.slotId === ctx.params[0] && b.status !== 'cancelled');
    if (hasBookings) fail(409, 'This departure has active bookings. Set it to inactive instead.');
    const [removed] = ctx.db.slots.splice(index, 1);
    ctx.db.bookings = ctx.db.bookings.filter((b) => b.slotId !== removed.id);
    ctx.dirty = true;
    return { deleted: removed.id };
  };

  /* ---- Tour packages (director CRUD) ---- */
  function validatePackage(body, existing, db) {
    const code = existing ? existing.code : String(body.code || '').trim().toUpperCase();
    if (!existing) {
      if (!/^[A-Z]{4}-\d{2}$/.test(code)) fail(422, 'Use a package code like MOND-08 (four letters, a dash, two digits).', 'code');
      if (db.packages.some((p) => p.code === code)) fail(409, 'A package with this code already exists.', 'code');
    }
    const nation = cleanText(body.nation, 2, 30, 'Nation', 'nation');
    const name = cleanText(body.name, 5, 120, 'Package name', 'name');
    const dur = String(body.dur || '').trim().toUpperCase();
    if (!/^\d{1,2}D\d{1,2}N$/.test(dur)) fail(422, 'Duration should look like 4D3N.', 'dur');
    const base = Number(body.base);
    if (!Number.isInteger(base) || base < 1000 || base > 1000000) fail(422, 'Regular price must be a whole number from 1,000 to 1,000,000.', 'base');
    const peak = Number(body.peak);
    if (!Number.isInteger(peak) || peak < base) fail(422, 'Peak price must be a whole number, at least the regular price.', 'peak');
    return {
      code,
      slug: existing ? existing.slug : nation.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      nation,
      name,
      dur,
      base,
      peak,
      active: body.active !== undefined ? Boolean(body.active) : true
    };
  }

  handlers.createPackage = (ctx) => {
    requireRole(ctx, 'director');
    const pkg = validatePackage(ctx.body, null, ctx.db);
    ctx.db.packages.push(pkg);
    ctx.dirty = true;
    return { ...pkg, departures: [] };
  };

  handlers.updatePackage = (ctx) => {
    requireRole(ctx, 'director');
    const existing = ctx.db.packages.find((p) => p.code === ctx.params[0]);
    if (!existing) fail(404, 'Package not found.');
    Object.assign(existing, validatePackage({ ...existing, ...ctx.body }, existing, ctx.db));
    ctx.dirty = true;
    return { ...existing };
  };

  handlers.deletePackage = (ctx) => {
    requireRole(ctx, 'director');
    const code = ctx.params[0];
    const index = ctx.db.packages.findIndex((p) => p.code === code);
    if (index === -1) fail(404, 'Package not found.');
    const slotIds = ctx.db.slots.filter((s) => s.packageCode === code).map((s) => s.id);
    const hasActive = ctx.db.bookings.some((b) => slotIds.includes(b.slotId) && b.status !== 'cancelled');
    if (hasActive) fail(409, 'This package has active bookings. Deactivate it instead.');
    const removedRefs = ctx.db.bookings.filter((b) => slotIds.includes(b.slotId)).map((b) => b.ref);
    ctx.db.bookings = ctx.db.bookings.filter((b) => !removedRefs.includes(b.ref));
    ctx.db.passengers = ctx.db.passengers.filter((p) => !removedRefs.includes(p.bookingRef));
    ctx.db.slots = ctx.db.slots.filter((s) => s.packageCode !== code);
    ctx.db.packages.splice(index, 1);
    ctx.dirty = true;
    return { deleted: code };
  };

  /* Route table: method, path pattern, handler */
  const ROUTES = [
    ['POST',   /^\/auth\/register$/,        handlers.register],
    ['POST',   /^\/auth\/login$/,           handlers.login],
    ['POST',   /^\/auth\/logout$/,          handlers.logout],
    ['GET',    /^\/session$/,               handlers.session],
    ['GET',    /^\/account\/profile$/,      handlers.profile],
    ['PATCH',  /^\/account\/profile$/,     handlers.updateProfile],
    ['PATCH',  /^\/account\/password$/,    handlers.changePassword],
    ['GET',    /^\/inquiries$/,             handlers.inquiries],
    ['POST',   /^\/inquiries$/,             handlers.createInquiry],
    ['POST',   /^\/bookings\/lookup$/,      handlers.lookupBooking],
    ['GET',    /^\/packages$/,              handlers.packages],
    ['GET',    /^\/slots$/,                 handlers.slots],
    ['GET',    /^\/bookings$/,              handlers.bookings],
    ['POST',   /^\/bookings$/,              handlers.createBooking],
    ['GET',    /^\/bookings\/([^/]+)$/,     handlers.booking],
    ['PATCH',  /^\/bookings\/([^/]+)$/,     handlers.updateBooking],
    ['GET',    /^\/passengers$/,            handlers.passengers],
    ['PATCH',  /^\/passengers\/([^/]+)\/verification$/, handlers.verifyPassenger],
    ['PATCH',  /^\/passengers\/([^/]+)$/,   handlers.updatePassenger],
    ['DELETE', /^\/passengers\/([^/]+)$/,   handlers.deletePassenger],
    ['POST',   /^\/packages$/,              handlers.createPackage],
    ['PATCH',  /^\/packages\/([^/]+)$/,    handlers.updatePackage],
    ['DELETE', /^\/packages\/([^/]+)$/,    handlers.deletePackage],
    ['GET',    /^\/dashboard\/stats$/,      handlers.dashboardStats],
    ['GET',    /^\/inventory$/,             handlers.inventory],
    ['POST',   /^\/inventory$/,             handlers.createSlot],
    ['PATCH',  /^\/inventory\/([^/]+)$/,    handlers.updateSlot],
    ['DELETE', /^\/inventory\/([^/]+)$/,    handlers.deleteSlot]
  ];

  /* ------------------------------------------------------------------------
     Transports
     ------------------------------------------------------------------------ */
  function localRequest(method, rawPath, body) {
    try {
      const parts = rawPath.split('?');
      const path = parts[0];
      const query = Object.fromEntries(new URLSearchParams(parts[1] || ''));
      const route = ROUTES.find((r) => r[0] === method && r[1].test(path));
      if (!route) return Promise.reject(new ApiError(404, 'Not found.'));

      const db = loadDb();
      const params = (path.match(route[1]) || []).slice(1).map(decodeURIComponent);
      const ctx = { db, body: body || {}, query, params, session: readSession(), dirty: false, setSession: undefined };
      const result = route[2](ctx);

      if (ctx.dirty) saveDb(db);
      if (ctx.setSession !== undefined) {
        if (ctx.setSession) writeSession(ctx.setSession);
        else clearSession();
      }
      return Promise.resolve(clone(result));
    } catch (err) {
      if (err instanceof ApiError) return Promise.reject(err);
      console.error('[SNE data] Local request failed:', err);
      return Promise.reject(new ApiError(500, 'Something went wrong. Please try again.'));
    }
  }

  async function remoteRequest(method, path, body) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(CONFIG.apiBase + '/api' + path, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      let data;
      try {
        data = await res.json();
      } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        throw new ApiError(502, 'The server returned an invalid response.');
      }
      if (!res.ok) throw new ApiError(res.status, data.message || 'Request failed.', data.field);
      return data;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (err && err.name === 'AbortError') {
        throw new ApiError(408, 'The server took too long to respond. Please try again.');
      }
      throw new ApiError(0, 'Unable to reach the server. Check your connection and try again.');
    } finally {
      clearTimeout(timeoutId);
    }
  }

  function call(method, path, body) {
    return CONFIG.apiBase ? remoteRequest(method, path, body) : localRequest(method, path, body);
  }

  function withQuery(path, params) {
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== '' && v != null) qs.set(k, v); });
    const s = qs.toString();
    return s ? path + '?' + s : path;
  }

  const enc = encodeURIComponent;

  const api = {
    session: () => call('GET', '/session').catch((err) => (err.status === 401 ? null : Promise.reject(err))),
    register: (data) => call('POST', '/auth/register', data),
    login: (data) => call('POST', '/auth/login', data),
    logout: () => call('POST', '/auth/logout'),
    profile: () => call('GET', '/account/profile'),
    updateProfile: (data) => call('PATCH', '/account/profile', data),
    changePassword: (data) => call('PATCH', '/account/password', data),
    inquiries: () => call('GET', '/inquiries'),
    createInquiry: (data) => call('POST', '/inquiries', data),

    packages: () => call('GET', '/packages'),
    slots: (query) => call('GET', withQuery('/slots', query)),

    bookings: (query) => call('GET', withQuery('/bookings', query)),
    booking: (ref) => call('GET', '/bookings/' + enc(ref)),
    lookupBooking: (data) => call('POST', '/bookings/lookup', data),
    createBooking: (data) => call('POST', '/bookings', data),
    updateBooking: (ref, data) => call('PATCH', '/bookings/' + enc(ref), data),

    passengers: (query) => call('GET', withQuery('/passengers', query)),
    updatePassenger: (id, data) => call('PATCH', '/passengers/' + enc(id), data),
    verifyPassenger: (id, data) => call('PATCH', '/passengers/' + enc(id) + '/verification', data),
    deletePassenger: (id) => call('DELETE', '/passengers/' + enc(id)),

    createPackage: (data) => call('POST', '/packages', data),
    updatePackage: (code, data) => call('PATCH', '/packages/' + enc(code), data),
    deletePackage: (code) => call('DELETE', '/packages/' + enc(code)),

    stats: () => call('GET', '/dashboard/stats'),
    inventory: () => call('GET', '/inventory'),
    createSlot: (data) => call('POST', '/inventory', data),
    updateSlot: (id, data) => call('PATCH', '/inventory/' + enc(id), data),
    deleteSlot: (id) => call('DELETE', '/inventory/' + enc(id))
  };

  root.SNE = root.SNE || {};
  root.SNE.config = Object.freeze({ ...CONFIG, usingRemote: Boolean(CONFIG.apiBase) });
  root.SNE.ApiError = ApiError;
  root.SNE.api = Object.freeze(api);
  root.SNE.addons = ADDONS;
  root.SNE.helpers = Object.freeze({
    todayIso,
    deadlineFor,
    priceFor,
    amountPaidFor,
    splitName,
    isValidIdNumber: (value) => ID_RE.test(value),
    isValidContactPhone: (value) => PHONE_RE.test(value)
  });
  root.SNE.resetDemoData = function () {
    storage.remove(CONFIG.dbKey);
    storage.remove(CONFIG.sessionKey);
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* ---- sne-ui.js ---- */
/* ==========================================================================
   Seven Nations Expedition: Shared UI helpers (sne-ui.js)
   DOM builders, dialogs, toasts, inline validation, countdown timers,
   and formatters used by the customer portal and director dashboard.
   Requires sne-data.js to be loaded first.
   ========================================================================== */
(function (root) {
  'use strict';

  const TZ = 'Asia/Manila';

  function $(sel, scope) { return (scope || document).querySelector(sel); }
  function $$(sel, scope) { return Array.from((scope || document).querySelectorAll(sel)); }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([key, value]) => {
      if (value === undefined || value === null || value === false) return;
      if (key === 'text') node.textContent = value;
      else if (key === 'html') throw new Error('html attribute is not allowed');
      else if (key === 'class') node.className = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (value === true) node.setAttribute(key, '');
      else node.setAttribute(key, String(value));
    });
    (children || []).forEach((child) => {
      if (child == null || child === false) return;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  /* ---------- Formatters ---------- */
  function fmtPeso(amount) {
    return '₱' + Math.round(Number(amount) || 0).toLocaleString('en-PH');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + 'T00:00:00+08:00') : new Date(iso);
    return d.toLocaleDateString('en-PH', { timeZone: TZ, year: 'numeric', month: 'short', day: 'numeric' });
  }

  function fmtDateTime(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-PH', { timeZone: TZ, year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  const STATUS_LABELS = {
    pending: 'Pending', confirmed: 'Confirmed', cancelled: 'Cancelled',
    unpaid: 'Unpaid', deposit: 'Deposit paid', paid: 'Paid in full', refunded: 'Refunded',
    verified: 'Verified', needs_review: 'Needs correction',
    new: 'New', contacted: 'Contacted', in_progress: 'In progress',
    resolved: 'Resolved', closed: 'Closed'
  };

  function statusBadge(value) {
    const tone = {
      confirmed: 'ok', paid: 'ok', verified: 'ok', resolved: 'ok',
      pending: 'warn', deposit: 'warn', unpaid: 'warn', new: 'warn',
      contacted: 'warn', in_progress: 'warn',
      cancelled: 'bad', needs_review: 'bad', refunded: 'muted'
    }[value] || 'muted';
    return el('span', { class: 'sne-badge is-' + tone, text: STATUS_LABELS[value] || value });
  }

  function csvField(value) {
    let text = String(value == null ? '' : value);
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function downloadManifest(booking) {
    const passengers = Array.isArray(booking.passengers) ? booking.passengers : [];
    if (!passengers.length) {
      toast('This booking has no passenger records to export.', 'bad');
      return;
    }
    const verificationSupported = passengers.every((passenger) => passenger.verificationSupported !== false);
    const allVerified = verificationSupported && passengers.every((passenger) => passenger.verificationStatus === 'verified');
    const columns = [
      'Booking reference', 'Invoice reference', 'Package', 'Nation', 'Departure',
      'Traveler', 'Guest type', 'Date of birth', 'ID/passport', 'Dietary requirements',
      'Emergency contact', 'Emergency phone', 'Verification status', 'Manifest state'
    ];
    const rows = passengers.map((passenger) => [
      booking.ref, booking.invoice, booking.packageName, booking.nation, booking.departureDate,
      passenger.name || [passenger.firstName, passenger.lastName].filter(Boolean).join(' '),
      passenger.type, passenger.dobSupported === false ? 'Not stored' : passenger.dob,
      passenger.idNumber, passenger.diet, passenger.emergencyName, passenger.emergencyPhone,
      verificationSupported ? (passenger.verificationStatus || 'pending') : 'Not tracked',
      allVerified ? 'FINAL' : (verificationSupported ? 'DRAFT - review pending' : 'DRAFT - verification not tracked')
    ]);
    const csv = [columns, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = el('a', {
      href: url,
      download: 'manifest-' + String(booking.invoice || booking.ref).replace(/[^A-Za-z0-9_-]/g, '-') + '.csv'
    });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  /* ---------- Toasts ---------- */
  let toastRegion = null;
  function toast(message, kind) {
    if (!toastRegion) {
      toastRegion = el('div', { class: 'sne-toasts', role: 'status', 'aria-live': 'polite' });
      document.body.append(toastRegion);
    }
    const item = el('div', { class: 'sne-toast is-' + (kind || 'ok'), text: message });
    toastRegion.append(item);
    setTimeout(() => item.remove(), 4200);
  }

  /* ---------- Dialogs ---------- */
  /* createDialog returns a reusable dialog. Call open(), read .body/.footer,
     and call setActions() before each open. Removes its own DOM on close. */
  function createDialog(title) {
    const id = 'dlg-' + Math.random().toString(36).slice(2, 8);
    const titleEl = el('h2', { id: id + '-title', text: title || '' });
    const body = el('div', { class: 'modal-body' });
    const footer = el('div', { class: 'modal-actions' });
    const closeX = el('button', { type: 'button', class: 'modal-x', 'aria-label': 'Close dialog', text: '×' });
    const dialog = el('dialog', { class: 'modal sne-dialog', 'aria-labelledby': id + '-title' }, [
      el('div', { class: 'modal-box' }, [closeX, titleEl, body, footer])
    ]);
    document.body.append(dialog);

    const api = {
      dialog, body, footer,
      setTitle(text) { titleEl.textContent = text; },
      setBody(nodes) { body.replaceChildren(...nodes); },
      setActions(actions) {
        footer.replaceChildren(...actions.map((a) => el('button', {
          type: a.type || 'button',
          class: a.class || 'btn',
          text: a.label,
          disabled: a.disabled
        }, [])));
        actions.forEach((a, i) => {
          if (a.onClick) footer.children[i].addEventListener('click', a.onClick);
        });
        return footer.children;
      },
      open(opener) {
        api._opener = opener || document.activeElement;
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
        document.body.classList.add('modal-open');
        const first = dialog.querySelector('input, select, textarea, button.btn');
        if (first) first.focus();
      },
      close() {
        if (dialog.open) dialog.close();
      }
    };

    closeX.addEventListener('click', () => api.close());
    dialog.addEventListener('click', (event) => { if (event.target === dialog) api.close(); });
    dialog.addEventListener('close', () => {
      document.body.classList.remove('modal-open');
      if (api._opener && typeof api._opener.focus === 'function') api._opener.focus();
      if (typeof api.onClosed === 'function') api.onClosed();
    });
    return api;
  }

  /* Promise-based confirm dialog. Resolves true only on explicit confirmation. */
  function confirmDialog({ title, message, confirmLabel, danger }) {
    return new Promise((resolve) => {
      const dlg = createDialog(title);
      dlg.setBody([el('p', { text: message })]);
      let settled = false;
      const finish = (value) => { if (!settled) { settled = true; resolve(value); } dlg.close(); };
      dlg.setActions([
        { label: 'Cancel', class: 'btn alt', onClick: () => finish(false) },
        { label: confirmLabel || 'Confirm', class: danger ? 'btn sne-danger' : 'btn', onClick: () => finish(true) }
      ]);
      dlg.onClosed = () => { if (!settled) { settled = true; resolve(false); } dlg.dialog.remove(); };
      dlg.open();
    });
  }

  /* ---------- Inline validation ---------- */
  function setFieldError(input, message) {
    if (!input) return;
    const errId = input.id + '-error';
    let err = document.getElementById(errId);
    if (!message) {
      if (err) err.remove();
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      return;
    }
    if (!err) {
      err = el('p', { class: 'field-error', id: errId, 'data-sne-error': '' });
      input.insertAdjacentElement('afterend', err);
    }
    err.textContent = message;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', errId);
  }

  function clearFieldErrors(form) {
    $$('[data-sne-error]', form).forEach((n) => n.remove());
    $$('[aria-invalid="true"]', form).forEach((n) => {
      n.removeAttribute('aria-invalid');
      n.removeAttribute('aria-describedby');
    });
  }

  /* rules: { fieldId: [ (value, form) => message | null, ... ] }
     Returns { valid, errors: [{ id, message }] } and shows inline errors. */
  function validateForm(form, rules) {
    clearFieldErrors(form);
    const errors = [];
    Object.entries(rules).forEach(([id, checks]) => {
      const input = document.getElementById(id);
      if (!input) return;
      const value = input.type === 'checkbox' ? input.checked : input.value;
      const message = checks.map((check) => check(value, form)).find(Boolean);
      if (message) {
        errors.push({ id, message });
        setFieldError(input, message);
      }
    });
    if (errors.length) {
      const first = document.getElementById(errors[0].id);
      if (first) first.focus();
    }
    return { valid: errors.length === 0, errors };
  }

  /* Summary box for form-level errors (e.g. a failed API call). */
  function showFormAlert(box, messages) {
    if (!box) return;
    const list = (messages || []).filter(Boolean);
    if (!list.length) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    box.hidden = false;
    box.replaceChildren(
      el('p', { text: list.length === 1 ? 'Please fix this before continuing:' : 'Please fix these before continuing:' }),
      el('ul', {}, list.map((m) => el('li', { text: m })))
    );
    box.focus();
  }

  const rules = {
    required: (label) => (v) => (String(v || '').trim() ? null : label + ' is required.'),
    minLen: (min, label) => (v) => (String(v || '').trim().length >= min ? null : label + ' must be at least ' + min + ' characters.'),
    maxLen: (max, label) => (v) => (String(v || '').trim().length <= max ? null : label + ' must be ' + max + ' characters or fewer.'),
    email: () => (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim()) ? null : 'Enter a valid email address, like name@example.com.'),
    password: () => (v) => {
      const s = String(v || '');
      if (s.length < 8) return 'Use at least 8 characters.';
      if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return 'Include at least one letter and one number.';
      return null;
    },
    phonePH: (optional) => (v) => {
      const s = String(v || '').replace(/[\s-]/g, '');
      if (!s) return optional ? null : 'Mobile number is required.';
      return /^(\+63|0)9\d{9}$/.test(s) ? null : 'Enter a Philippine mobile number, like 0917 123 4567.';
    },
    integer: (min, max, label) => (v) => {
      const n = Number(v);
      if (String(v).trim() === '' || !Number.isInteger(n)) return label + ' must be a whole number.';
      if (n < min || n > max) return label + ' must be from ' + min + ' to ' + max + '.';
      return null;
    },
    isoDate: (label) => (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? null : label + ' is required.'),
    notPastDate: (label) => (v) => (v && v < root.SNE.helpers.todayIso() ? label + ' cannot be in the past.' : null),
    notFutureDate: (label) => (v) => (v && v > root.SNE.helpers.todayIso() ? label + ' cannot be in the future.' : null),
    match: (otherId, label) => (v) => (v === (document.getElementById(otherId) || {}).value ? null : label + ' does not match.')
  };

  /* ---------- Countdown timers ---------- */
  function countdownParts(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    return {
      days: Math.floor(total / 86400),
      hours: Math.floor((total % 86400) / 3600),
      minutes: Math.floor((total % 3600) / 60),
      seconds: total % 60
    };
  }

  function formatCountdown(ms) {
    const p = countdownParts(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return p.days + 'd ' + pad(p.hours) + 'h ' + pad(p.minutes) + 'm ' + pad(p.seconds) + 's';
  }

  /* Elements with data-countdown-target (ISO time) and optional
     data-countdown-done (text shown once the time has passed). */
  let countdownTimer = null;
  function tickCountdowns() {
    const now = Date.now();
    $$('[data-countdown-target]').forEach((node) => {
      const target = Date.parse(node.dataset.countdownTarget);
      if (Number.isNaN(target)) return;
      const remaining = target - now;
      if (remaining <= 0) {
        node.textContent = node.dataset.countdownDone || 'Closed';
        node.classList.add('is-closed');
      } else {
        node.textContent = formatCountdown(remaining);
        node.classList.remove('is-closed');
      }
    });
  }

  function startCountdowns() {
    tickCountdowns();
    if (countdownTimer === null) countdownTimer = setInterval(tickCountdowns, 1000);
  }

  function setBusy(button, busy, busyLabel) {
    if (!button) return;
    if (busy) {
      button.dataset.idleLabel = button.textContent;
      button.textContent = busyLabel || 'Please wait…';
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    } else {
      button.textContent = button.dataset.idleLabel || button.textContent;
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  function errorMessage(err) {
    if (err && err.message) return err.message;
    return 'Something went wrong. Please try again.';
  }


  /* ---------- Portal router: one page, hash routes ---------- */
  const PORTAL_ROUTES = ['account', 'profile', 'booking-lookup', 'my-bookings', 'director-login', 'dashboard'];
  const DIRECTOR_ROUTES = ['director-login', 'dashboard'];
  const isDirectorPortal = new URLSearchParams(window.location.search).get('portal') === 'director' ||
    /\/director\/?$/.test(window.location.pathname);
  const PORTAL_TITLES = {
    'account': 'Log in',
    'profile': 'Your profile',
    'booking-lookup': 'Find your booking',
    'my-bookings': 'My Bookings',
    'director-login': 'Director sign-in',
    'dashboard': 'Director Dashboard'
  };
  const baseTitle = document.title;
  const routeHandlers = {};
  let hasShownRoute = false;

  function routeFromHash() {
    return window.location.hash.replace(/^#/, '');
  }

  function onRoute(route, handler) {
    routeHandlers[route] = handler;
  }

  function go(route) {
    if (window.location.hash === '#' + route) showRoute(route);
    else window.location.hash = route;
  }

  function redirectToDirectorPortal(route) {
    const url = new URL(window.location.href);
    url.searchParams.set('portal', 'director');
    url.hash = route;
    window.location.replace(url.href);
  }

  function redirectToCustomerPortal(route) {
    const url = new URL(window.location.href);
    url.searchParams.delete('portal');
    url.hash = route;
    window.location.replace(url.href);
  }

  function showRoute(hash) {
    if (!isDirectorPortal && DIRECTOR_ROUTES.includes(hash)) {
      redirectToDirectorPortal(hash);
      return;
    }
    if (isDirectorPortal && !DIRECTOR_ROUTES.includes(hash)) {
      hash = 'director-login';
      window.history.replaceState(null, '', window.location.pathname + window.location.search + '#director-login');
    }

    const wasPortal = document.body.classList.contains('is-portal');
    const isPortal = PORTAL_ROUTES.includes(hash);
    document.body.classList.toggle('is-portal', isPortal);
    document.body.classList.toggle('is-director-entry', isDirectorPortal);
    document.body.classList.toggle('is-auth-entry', hash === 'account' || hash === 'director-login');
    $$('.portal-view').forEach((view) => {
      view.hidden = !(isPortal && view.dataset.route === hash);
    });

    if (isPortal) {
      document.title = PORTAL_TITLES[hash] + ' · Seven Nations Expedition';
      window.scrollTo(0, 0);
    } else {
      document.title = baseTitle;
      const target = hash ? document.getElementById(hash) : null;
      if (target) target.scrollIntoView();
    }

    const shouldLoadHome = !isPortal && (hash === '' || wasPortal || !hasShownRoute);
    hasShownRoute = true;
    const handler = isPortal ? routeHandlers[hash] : (shouldLoadHome ? routeHandlers.home : null);
    if (handler) {
      Promise.resolve().then(handler).catch((err) => toast(errorMessage(err), 'bad'));
    }
  }

  function startRouter() {
    window.addEventListener('hashchange', () => showRoute(routeFromHash()));
    if (!routeFromHash()) {
      window.history.replaceState(null, '', isDirectorPortal ? '?portal=director#director-login' : '#account');
    }
    showRoute(routeFromHash());
  }

  root.SNE.go = go;
  root.SNE.onRoute = onRoute;
  root.SNE.startRouter = startRouter;

  let headerSession = null;
  function syncHeaderNavigation(session) {
    headerSession = session || null;
    const director = Boolean(session && (session.role === 'director' || session.role === 'admin'));
    $$('[data-public-nav]').forEach((link) => { link.hidden = director || isDirectorPortal; });
    $$('[data-director-nav]').forEach((link) => { link.hidden = !director; });

    const accountLink = $('#accountNav');
    if (accountLink) {
      accountLink.hidden = director || isDirectorPortal;
      if (session && session.role === 'customer') {
        accountLink.href = '#profile';
        accountLink.textContent = 'Profile';
      } else {
        accountLink.href = '#account';
        accountLink.textContent = 'Log in';
      }
    }

    const bookingsLink = $('#myBookingsNav');
    if (bookingsLink) bookingsLink.hidden = isDirectorPortal || !(session && session.role === 'customer');

    const logoutLink = $('#headerLogout');
    if (logoutLink) logoutLink.hidden = !session;
  }

  root.SNE.syncHeaderNavigation = syncHeaderNavigation;

  const nav = $('#nav');
  const menuToggle = $('#menu');
  if (nav) {
    nav.addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (!link) return;
      if (menuToggle) menuToggle.checked = false;

      const sectionId = link.dataset.dashboardTarget;
      if (!sectionId) return;
      event.preventDefault();
      const scrollToSection = () => {
        const section = document.getElementById(sectionId);
        if (section && !section.closest('[hidden]')) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      if (window.location.hash === '#dashboard') {
        scrollToSection();
      } else {
        window.addEventListener('hashchange', scrollToSection, { once: true });
        go('dashboard');
      }
    });
  }

  const headerLogout = $('#headerLogout');
  if (headerLogout) {
    headerLogout.addEventListener('click', async (event) => {
      event.preventDefault();
      try {
        await root.SNE.api.logout();
        const landingRoute = headerSession && ['director', 'admin'].includes(headerSession.role) ? 'director-login' : 'account';
        syncHeaderNavigation(null);
        go(landingRoute);
      } catch (err) {
        toast(errorMessage(err), 'bad');
      }
    });
  }

  if (nav) {
    root.SNE.api.session()
      .then((session) => {
        syncHeaderNavigation(session);
        if (isDirectorPortal && session && session.role === 'customer') {
          redirectToCustomerPortal('account');
        }
      })
      .catch((err) => toast('Unable to verify your sign-in: ' + errorMessage(err), 'bad'));
  }

  root.SNEUI = Object.freeze({
    $, $$, el, fmtPeso, fmtDate, fmtDateTime, statusBadge, STATUS_LABELS, downloadManifest,
    toast, createDialog, confirmDialog,
    setFieldError, clearFieldErrors, validateForm, showFormAlert, rules,
    countdownParts, formatCountdown, startCountdowns,
    setBusy, errorMessage
  });
})(typeof window !== 'undefined' ? window : globalThis);
/* ==========================================================================
   Seven Nations Expedition: Shared Interactive Script (main.js)
   ========================================================================== */

(function () {
  'use strict';

  /* ========================================================================
     1. SHARED DATA & CONFIGURATION
     ======================================================================== */
  const PACKAGES = {
    mond: {
      nation: 'Mondstadt',
      slug: 'mondstadt',
      code: 'MOND-01',
      name: 'The City of Freedom Expedition',
      base: 12500,
      peak: 15600,
      katheryneNote: '“Mondstadt’s winds are gentle—3D2N starting at ₱12,500 per person.”',
      directorTip: 'Start your morning walk around Cider Lake before 8 AM while the windmills catch the east breeze.',
      packingTips: [
        'Light windbreaker for Cider Lake breeze',
        'Comfortable walking shoes for cobblestone streets',
        'Reusable water bottle & daypack',
        'Valid ID / Adventurers’ Guild pass'
      ]
    },
    liyue: {
      nation: 'Liyue',
      slug: 'liyue',
      code: 'LIYU-02',
      name: 'The Harbor of Stone and Commerce',
      base: 15000,
      peak: 18800,
      katheryneNote: '“Liyue Harbor awaits! A 4D3N culinary route starts at ₱15,000.”',
      directorTip: 'Save your appetite for Chihu Rock at dusk—street vendors serve fresh Mora Meat right off the grill.',
      packingTips: [
        'Sturdy hiking shoes for stone staircases',
        'Light breathable clothing for harbor walks',
        'Camera for Wangshu & harbor views',
        'Valid ID & digital booking voucher'
      ]
    },
    inazuma: {
      nation: 'Inazuma',
      slug: 'inazuma',
      code: 'INAZ-03',
      name: 'The Realm of Eternal Thunder',
      base: 18000,
      peak: 22500,
      katheryneNote: '“Crossing the storm to Inazuma? Our 4D3N cultural tour is ₱18,000.”',
      directorTip: 'Carry a compact umbrella even on sunny mornings; Narukami Island weather shifts fast.',
      packingTips: [
        'Compact umbrella (frequent coastal showers)',
        'Modest attire for Grand Narukami Shrine',
        'Portable power bank',
        'Valid ID & ferry boarding pass'
      ]
    },
    sumeru: {
      nation: 'Sumeru',
      slug: 'sumeru',
      code: 'SUME-04',
      name: 'The City of Wisdom & Rainforest Retreat',
      base: 14000,
      peak: 17500,
      katheryneNote: '“Wisdom lies in Sumeru’s rainforests—3D2N adventures begin at ₱14,000.”',
      directorTip: 'Wear breathable cotton and waterproof boots—rainforest canopy trails stay misty until noon.',
      packingTips: [
        'Insect repellent & rain poncho for rainforest',
        'Breathable cotton clothing & sun hat',
        'Waterproof pouch for electronics',
        'Valid ID & Akademiya visitor pass'
      ]
    },
    fontaine: {
      nation: 'Fontaine',
      slug: 'fontaine',
      code: 'FONT-05',
      name: 'The Capital of Justice, Steam, and Aquanics',
      base: 20000,
      peak: 25000,
      katheryneNote: '“Ah, Fontaine! Expect 5D4N of clockwork elegance from ₱20,000.”',
      directorTip: 'Book an evening seat at Opera Epiclese; the aquabus ride back under the lamps is unforgettable.',
      packingTips: [
        'Smart-casual outfit for Opera Epiclese',
        'Light raincoat or compact umbrella',
        'Comfortable shoes for Court of Fontaine',
        'Valid ID & aquabus pass'
      ]
    },
    natlan: {
      nation: 'Natlan',
      slug: 'natlan',
      code: 'NATL-06',
      name: 'The Land of Ash, Hot Springs, and Valor',
      base: 16500,
      peak: 20600,
      katheryneNote: '“Pack for hot springs and valor—Natlan’s 4D3N expedition is ₱16,500.”',
      directorTip: 'Pack quick-dry swimwear and hydration gear—thermal springs feel best right after canyon hikes.',
      packingTips: [
        'Swimwear & quick-dry towel for hot springs',
        'High-SPF sunscreen & sunglasses',
        'Trail sneakers for volcanic canyon walks',
        'Valid ID & hydration flask'
      ]
    },
    snezhnaya: {
      nation: 'Snezhnaya',
      slug: 'snezhnaya',
      code: 'SNEZ-07',
      name: 'The Eternal White Tundra',
      base: 22000,
      peak: 27500,
      katheryneNote: '“Bundle up for the tundra! Snezhnaya’s 5D4N winter tour is ₱22,000.”',
      directorTip: 'Layer thermal wool underneath your coat; aurora sightings peak past midnight near the palace.',
      packingTips: [
        'Heavy insulated winter coat & thermal layers',
        'Waterproof snow boots & wool socks',
        'Insulated gloves, scarf & beanie',
        'Valid ID & cold-weather skin balm'
      ]
    }
  };

  const PACKAGE_LIST = Object.values(PACKAGES);

  const DEPARTURES = [
    { label: 'Nov 7, 2026',  iso: '2026-11-07', season: 'Regular', slots: 12 },
    { label: 'Nov 21, 2026', iso: '2026-11-21', season: 'Regular', slots: 5  },
    { label: 'Dec 19, 2026', iso: '2026-12-19', season: 'Peak',    slots: 2  }
  ];

  const CHILD_RATE    = 0.75;
  const DEPOSIT       = 5000;
  const MAX_TRAVELERS = 20;
  const STORAGE_KEY   = 'sne_saved_pkgs';


  /* ========================================================================
     2. DOM & FORMATTING HELPERS
     ======================================================================== */
  const $  = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const peso          = (amount) => '₱' + Math.round(amount).toLocaleString('en-PH');
  const plural        = (n, word, many) => n + ' ' + (n === 1 ? word : (many || word + 's'));
  const toInt         = (value) => (/^\d+$/.test(String(value).trim()) ? parseInt(value, 10) : NaN);
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value);
    });
    children.forEach((child) => node.append(child));
    return node;
  }

  function summaryList(rows) {
    const dl = el('dl', { class: 'modal-list' });
    rows.forEach(([label, value]) => {
      dl.append(el('dt', { text: label }), el('dd', { text: value }));
    });
    return dl;
  }


  /* ========================================================================
     3. UI COMPONENTS (MODAL & FORM VALIDATION)
     ======================================================================== */
  const Modal = (function () {
    let dialog, titleEl, bodyEl;
    let opener     = null;
    let afterClose = null;

    function build() {
      dialog  = el('dialog', { class: 'modal', 'aria-labelledby': 'modalTitle' });
      titleEl = el('h2', { id: 'modalTitle' });
      bodyEl  = el('div', { class: 'modal-body' });

      const closeX   = el('button', { type: 'button', class: 'modal-x', 'aria-label': 'Close dialog', text: '×' });
      const closeBtn = el('button', { type: 'button', class: 'btn', text: 'Close' });
      const actions  = el('div', { class: 'modal-actions' }, [closeBtn]);
      const box      = el('div', { class: 'modal-box' }, [closeX, titleEl, bodyEl, actions]);

      dialog.append(box);
      document.body.append(dialog);

      closeX.addEventListener('click', close);
      closeBtn.addEventListener('click', close);
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) close();
      });

      dialog.addEventListener('close', () => {
        document.body.classList.remove('modal-open');
        if (opener && typeof opener.focus === 'function') opener.focus();
        if (afterClose) {
          const run = afterClose;
          afterClose = null;
          run();
        }
      });
    }

    function open({ title, body, onClose }) {
      if (!dialog) build();
      opener = document.activeElement;
      afterClose = onClose || null;
      titleEl.textContent = title;
      bodyEl.replaceChildren(...(Array.isArray(body) ? body : [body]));
      document.body.classList.add('modal-open');

      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');

      dialog.querySelector('.modal-x').focus();
    }

    function close() {
      if (!dialog) return;
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
        dialog.dispatchEvent(new Event('close'));
      }
    }

    return { open, close };
  })();

  const checks = {
    required: (label) => (value) => (value ? '' : 'Please enter ' + label + '.'),

    firstName: (value) => {
      const v = (value || '').trim();
      if (!v) return 'Please enter your first name.';
      if (!/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/.test(v)) return 'Use letters only (no numbers or symbols).';
      return '';
    },
    lastName: (value) => {
      const v = (value || '').trim();
      if (!v) return 'Please enter your last name.';
      if (!/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/.test(v)) return 'Use letters only (no numbers or symbols).';
      return '';
    },
    fullName: (value) => {
      if (!value) return 'Please enter your full name.';
      if (!/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/.test(value)) {
        return 'Use letters only (no numbers or symbols).';
      }
      if (value.split(/\s+/).length < 2) return 'Enter your first and last name.';
      return '';
    },

    email: (value) => {
      if (!value) return 'Please enter your email address.';
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)
        ? ''
        : 'Enter a valid email, like you@example.com.';
    },

    phone: (value) => {
      if (!value) return 'Please enter a contact number.';
      const digits = value.replace(/[\s\-().]/g, '');
      return /^\+?\d{7,15}$/.test(digits)
        ? ''
        : 'Enter a valid number, like 0917 123 4567.';
    }
  };

  function createValidator(form, rules, onValid) {
    form.noValidate = true;

    const read = (field) => (field.type === 'file' ? field.files : field.value.trim());

    function setError(field, message) {
      const errorId = field.id + '-error';
      let note = document.getElementById(errorId);

      if (!message) {
        if (note) note.remove();
        field.removeAttribute('aria-invalid');
        field.removeAttribute('aria-describedby');
        return;
      }

      if (!note) {
        note = el('p', { class: 'field-error', id: errorId });
        field.insertAdjacentElement('afterend', note);
      }

      note.textContent = message;
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', errorId);
    }

    function runRule(rule) {
      const field   = $(rule.field, form);
      const message = rule.check(read(field), field) || '';
      setError(field, message);
      return message;
    }

    const recheck = (rule) => {
      if ($(rule.field, form).dataset.touched) runRule(rule);
    };

    rules.forEach((rule) => {
      const field = $(rule.field, form);

      field.addEventListener('blur',   () => { field.dataset.touched = '1'; runRule(rule); });
      field.addEventListener('change', () => { field.dataset.touched = '1'; runRule(rule); });
      field.addEventListener('input',  () => { if (field.dataset.touched) runRule(rule); });

      (rule.deps || []).forEach((selector) => {
        $$(selector, form).forEach((dep) => {
          dep.addEventListener('input',  () => recheck(rule));
          dep.addEventListener('change', () => recheck(rule));
        });
      });
    });

    function showSummary(problems) {
      let box = $('.form-alert', form);
      if (!problems.length) {
        if (box) box.remove();
        return;
      }

      if (!box) {
        box = el('div', { class: 'form-alert', role: 'alert', tabindex: '-1' });
        const submit = $('[type="submit"]', form);
        submit.parentNode.insertBefore(box, submit);
      }

      const list = el('ul', {}, problems.map(({ field, message }) => {
        const label = $('label[for="' + field.id + '"]', form);
        const name  = label ? label.textContent.replace(/\s*\(.*\)\s*$/, '') : field.id;
        return el('li', { text: name + ': ' + message });
      }));

      box.replaceChildren(
        el('p', {
          text: problems.length === 1
            ? 'Please fix 1 field before continuing.'
            : 'Please fix ' + problems.length + ' fields before continuing.'
        }),
        list
      );
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();

      const problems = [];
      rules.forEach((rule) => {
        const field = $(rule.field, form);
        field.dataset.touched = '1';
        const message = runRule(rule);
        if (message) problems.push({ field, message });
      });

      showSummary(problems);

      if (problems.length) {
        problems[0].field.focus();
        return;
      }
      onValid();
    });

    function reset() {
      form.reset();
      rules.forEach((rule) => {
        const field = $(rule.field, form);
        delete field.dataset.touched;
        setError(field, '');
      });
      showSummary([]);
    }

    return { reset };
  }


  /* ========================================================================
     4. GLOBAL NAVIGATION: FLOATING SCROLL COMPASS
     ======================================================================== */
  function initScrollCompass() {
    const heroEl = $('.hero') || $('.region-hero');
    if (!heroEl) return;

    const currentPath = window.location.pathname.split('/').pop() || 'index.html';
    const currentKey  = currentPath.replace('.html', '').toLowerCase();

    const wrap  = el('div', { class: 'floating-compass-wrap', id: 'floatingCompass' });
    const panel = el('div', { class: 'floating-compass-panel', hidden: '' });

    const closeBtn = el('button', {
      type: 'button',
      class: 'linkbtn',
      style: 'color:#f2b33d; padding:0; font-size:.82rem;',
      text: 'Hide ✕'
    });

    const head = el('div', { class: 'floating-compass-head' }, [
      el('strong', { text: 'Teyvat Compass' }),
      closeBtn
    ]);

    const nav = el('nav', { class: 'hero-compass', 'aria-label': 'Quick jump to Teyvat regions' });
    nav.append(
      el('span', { class: 'compass-orbit', 'aria-hidden': 'true' }),
      el('span', { class: 'compass-name', 'aria-hidden': 'true', text: 'TEYVAT' })
    );

    PACKAGE_LIST.forEach((pkg) => {
      const link = el('a', {
        class: `compass-node compass-${pkg.slug}`,
        href: `${pkg.slug}.html`,
        'aria-label': `Explore ${pkg.nation}`
      }, [
        el('span', { class: 'compass-dot' }),
        el('span', { class: 'compass-label', text: pkg.nation })
      ]);

      if (currentKey === pkg.slug) {
        link.setAttribute('aria-current', 'page');
      }
      nav.append(link);
    });

    const needle = el('span', { class: 'compass-needle', 'aria-hidden': 'true' });
    needle.innerHTML = `
      <svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <polygon points="10,100 100,92 190,100 100,108" fill="none" stroke="#E6B254" stroke-width="2" opacity=".8"/>
        <polygon points="30,100 100,97 170,100 100,103" fill="#E6B254" opacity=".9"/>
        <polygon points="100,20 104,100 100,180 96,100" fill="#FFEAA7" opacity=".7"/>
        <polygon points="100,10 115,100 100,190 85,100" fill="#E6B254"/>
        <polygon points="100,40 106,100 100,160 94,100" fill="#F4D03F"/>
      </svg>
    `;
    nav.append(needle);

    panel.append(
      head,
      el('p', {
        style: 'font-size:.78rem; color:#d6ebe7; margin-bottom:.25rem;',
        text: 'Select a node to jump directly to that nation.'
      }),
      nav
    );

    const iconSpan = el('span', { class: 'floating-compass-icon', 'aria-hidden': 'true' });
    iconSpan.innerHTML = `
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/>
        <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill="currentColor"/>
      </svg>
    `;

    const toggleBtn = el('button', {
      type: 'button',
      class: 'floating-compass-btn',
      'aria-expanded': 'false',
      'aria-label': 'Toggle Teyvat navigation compass'
    }, [
      iconSpan,
      el('span', { text: 'Teyvat Compass' })
    ]);

    const setOpen = (open) => {
      panel.hidden = !open;
      toggleBtn.setAttribute('aria-expanded', String(open));
    };

    toggleBtn.addEventListener('click', () => setOpen(panel.hidden));
    closeBtn.addEventListener('click', () => setOpen(false));

    wrap.append(panel, toggleBtn);
    document.body.append(wrap);

    const checkScroll = () => {
      const triggerY = Math.max(240, heroEl.offsetHeight * 0.65);
      const show     = window.scrollY > triggerY;
      wrap.classList.toggle('is-visible', show);
      if (!show) setOpen(false);
    };

    window.addEventListener('scroll', checkScroll, { passive: true });
    checkScroll();
  }

  /* ========================================================================
     5. LANDING PAGE: PACKAGES, SAVED HEARTS & BOOKING PREVIEWS
     ======================================================================== */
  function initSavedPersistence() {
    const pkgListWrap = $('#pkgListWrap');
    const savedLabel = $('label[for="onlysaved"]');
    if (!pkgListWrap) return;

    let savedIds = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');

    const updateBadge = () => {
      const checkboxes = $$('.pkg .toggle');
      const count = checkboxes.filter((cb) => cb.checked).length;
      if (savedLabel) {
        savedLabel.textContent = count ? `♥ Saved only (${count})` : '♥ Saved only';
      }
    };

    $$('.pkg .toggle').forEach((checkbox) => {
      if (savedIds.includes(checkbox.id)) checkbox.checked = true;
    });
    window.SNE.restoreSavedPackage = (card) => {
      const checkbox = $('.toggle', card);
      if (checkbox && savedIds.includes(checkbox.id)) checkbox.checked = true;
    };
    pkgListWrap.addEventListener('change', (event) => {
      if (!event.target.matches('.pkg .toggle')) return;
      savedIds = $$('.pkg .toggle:checked').map((checkbox) => checkbox.id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedIds));
      updateBadge();
    });

    updateBadge();
  }

  function initPackageCollapse() {
    const toggleListBtn = $('#toggleAllPkgs');
    const pkgListWrap   = $('#pkgListWrap');
    const collapsedBox  = $('#pkgCollapsedBox');
    const expandFromBox = $('#expandFromBox');
    const searchBtn     = $('#filter .btn');
    if (!toggleListBtn || !pkgListWrap) return;

    function setCollapsed(collapse) {
      pkgListWrap.hidden = collapse;
      if (collapsedBox) collapsedBox.hidden = !collapse;
      toggleListBtn.textContent = collapse ? 'Show all 7 packages' : 'Collapse list';
      toggleListBtn.setAttribute('aria-expanded', String(!collapse));
    }

    toggleListBtn.addEventListener('click', () => setCollapsed(!pkgListWrap.hidden));
    if (expandFromBox) expandFromBox.addEventListener('click', () => setCollapsed(false));
    if (searchBtn)     searchBtn.addEventListener('click', () => setCollapsed(false));
  }

  function initPackageFilter() {
    const form  = $('#filter');
    let cards = $$('.pkg');
    if (!form || !cards.length) return;

    const savedOnly  = $('#onlysaved');
    const status     = $('#pkgStatus');
    const clearBtn   = $('#pkgClear');
    const emptyBox   = $('#pkgEmpty');
    const emptyText  = $('#pkgEmptyText');
    const emptyReset = $('#pkgEmptyReset');
    const filterFields = [
      { key: 'nation', control: $('#dest') },
      { key: 'bud',    control: $('#bud') },
      { key: 'dur',    control: $('#dur') },
      { key: 'style',  control: $('#style') }
    ];

    const lastDeparture = DEPARTURES[DEPARTURES.length - 1].iso;

    function readFilters() {
      return {
        nation: $('#dest').value,
        date:   $('#date').value,
        bud:    $('#bud').value,
        dur:    $('#dur').value,
        style:  $('#style').value,
        saved:  savedOnly.checked
      };
    }

    function matches(card, f) {
      if (card.dataset.active === 'false') return false;
      if (f.nation && card.dataset.nation !== f.nation) return false;
      if (f.bud    && card.dataset.bud    !== f.bud)    return false;
      if (f.dur    && card.dataset.dur    !== f.dur)    return false;
      if (f.style  && card.dataset.style  !== f.style)  return false;
      if (f.date) {
        const code = card.dataset.packageCode || PACKAGE_LIST.find((pkg) => pkg.nation === card.dataset.nation)?.code;
        const liveSlots = window.SNE.liveSlots;
        if (Array.isArray(liveSlots)) {
          if (!liveSlots.some((slot) => slot.packageCode === code && slot.bookable && slot.date >= f.date)) return false;
        } else if (lastDeparture < f.date) {
          return false;
        }
      }
      if (f.saved  && !$('.toggle:checked', card))      return false;
      return true;
    }

    function syncOptionAvailability() {
      let selectionsChanged = true;

      while (selectionsChanged) {
        selectionsChanged = false;
        const f = readFilters();

        filterFields.forEach(({ key, control }) => {
          $$('option', control).forEach((option) => {
            if (!option.value) {
              option.disabled = false;
              return;
            }

            const candidate = { ...f, [key]: option.value };
            option.disabled = !cards.some((card) => matches(card, candidate));
          });

          if (control.value && control.selectedOptions[0].disabled) {
            control.value = '';
            selectionsChanged = true;
          }
        });
      }

    }

    function apply() {
      cards = $$('.pkg');
      syncOptionAvailability();
      const f = readFilters();
      let shown = 0;

      cards.forEach((card) => {
        const visible = matches(card, f);
        card.hidden = !visible;
        if (visible) shown++;
      });

      const active = Boolean(f.nation || f.date || f.bud || f.dur || f.style || f.saved);

      status.textContent = active
        ? `Showing ${shown} of ${cards.length} packages.`
        : `Showing all ${cards.length} packages.`;
      clearBtn.hidden = !active;
      emptyBox.hidden = shown !== 0;

      if (shown === 0) {
        if (f.saved && !$('.pkg .toggle:checked')) {
          emptyText.textContent = 'You haven’t saved any packages yet. Tap the ♥ on a package to save it.';
        } else if (f.date) {
          const liveDates = Array.isArray(window.SNE.liveSlots)
            ? window.SNE.liveSlots.filter((slot) => slot.bookable).map((slot) => slot.date).sort()
            : [];
          const latest = liveDates[liveDates.length - 1];
          emptyText.textContent = latest && latest < f.date
            ? 'There are no departures on or after that date. The latest available departure is ' + window.SNEUI.fmtDate(latest) + '.'
            : 'No packages have open departures on or after that date.';
        } else {
          emptyText.textContent = 'Try a different destination, budget, duration or style.';
        }
      }
    }

    const resetAll = () => {
      form.reset();
      savedOnly.checked = false;
      apply();
    };

    form.addEventListener('input', apply);
    form.addEventListener('change', apply);
    savedOnly.addEventListener('change', apply);
    cards.forEach((card) => {
      const heart = $('.toggle', card);
      if (heart) heart.addEventListener('change', apply);
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      apply();
    });
    $('.btn', form).addEventListener('click', apply);
    clearBtn.addEventListener('click', resetAll);
    if (emptyReset) emptyReset.addEventListener('click', resetAll);

    apply();
    window.SNE.applyPackageFilters = apply;
  }

  function initBookingDocPreviews() {
    const table = $('#bookings table');
    if (!table) return;

    table.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-doc], a.btn');
      if (!trigger) return;
      event.preventDefault();

      const row        = trigger.closest('tr');
      const cells      = $$('td', row);
      const refText    = cells[0]?.textContent.trim() || 'Booking';
      const dateText   = cells[1]?.textContent.trim() || '';
      const statusText = cells[3]?.textContent.trim() || '';

      Modal.open({
        title: trigger.textContent.trim(),
        body: [
          el('p', { text: 'Digital travel document preview for your Seven Nations Expedition reservation.' }),
          summaryList([
            ['Booking Ref',    refText],
            ['Departure Date', dateText],
            ['Status',         statusText],
            ['Issued By',      'Seven Nations Expedition · Mondstadt Office']
          ]),
          el('p', { class: 'notice sm', text: 'Prototype: PDF file generation is simulated in this frontend demo.' })
        ]
      });
    });
  }


  /* ========================================================================
     6. LANDING PAGE: INQUIRY FORM & INTERACTIVE FAQ / KATHERYNE
     ======================================================================== */
  function initInquiryForm() {
    const form = $('#inquiry');
    if (!form) return;

    let validator;
    const submit = $('button[type="submit"]', form);
    const status = $('#inqMsg');

    const rules = [
      { field: '#inFirst', check: checks.firstName },
      { field: '#inLast',  check: checks.lastName },
      { field: '#iemail', check: checks.email },
      { field: '#idest',  check: (value) => (value ? '' : 'Choose the nation you want to ask about.') },
      {
        field: '#imsg',
        check: (value) => {
          if (!value) return 'Tell us a little about your trip or question.';
          if (value.length < 10) return 'Please write at least 10 characters.';
          if (value.length > 1000) return `Please keep it under 1,000 characters (now ${value.length}).`;
          return '';
        }
      }
    ];

    validator = createValidator(form, rules, () => {
      const firstName = $('#inFirst').value.trim();
      const fullName = `${firstName} ${$('#inLast').value.trim()}`;
      submit.disabled = true;
      if (status) status.textContent = 'Saving your inquiry…';

      window.SNE.api.createInquiry({
        firstName,
        lastName: $('#inLast').value.trim(),
        email: $('#iemail').value.trim(),
        nation: $('#idest').value,
        message: $('#imsg').value.trim()
      }).then(() => {
        Modal.open({
          title: `Thank you, ${firstName}!`,
          body: [
            el('p', { text: 'Your inquiry has been saved. The agency can follow up using the email address you provided.' }),
            summaryList([
              ['Name', fullName],
              ['Email', $('#iemail').value.trim()],
              ['Destination', $('#idest').value]
            ]),
            el('p', { class: 'notice sm', text: 'No email is sent automatically by this prototype.' })
          ],
          onClose: () => validator.reset()
        });
        if (status) status.textContent = 'Inquiry saved successfully.';
      }).catch((err) => {
        if (status) status.textContent = err.message || 'Your inquiry could not be saved. Please try again.';
      }).finally(() => {
        submit.disabled = false;
      });
    });
  }

  function initFaqAndKatheryne() {
    const faqSection = $('#faq');
    if (!faqSection) return;

    const quoteEl   = $('.katheryne-quote', faqSection);
    const faqList   = $('.faqlist', faqSection);
    const items     = $$('details', faqList);
    const destField = $('#idest');
    const msgField  = $('#imsg');
    const heroDest  = $('#dest');

    const setKatheryneLine = (text) => {
      if (quoteEl) quoteEl.textContent = text;
    };

    if (destField) {
      destField.addEventListener('change', () => {
        const matched = PACKAGE_LIST.find((p) => p.nation === destField.value);
        setKatheryneLine(
          matched ? matched.katheryneNote : '“Ad astra abyssosque! Where shall we chart your next commission?”'
        );
      });

      if (heroDest) {
        heroDest.addEventListener('change', () => {
          if (heroDest.value && !destField.value) {
            destField.value = heroDest.value;
            destField.dispatchEvent(new Event('change'));
          }
        });
      }
    }

    items.forEach((detail) => {
      detail.addEventListener('toggle', () => {
        if (!detail.open) return;
        items.forEach((other) => {
          if (other !== detail) other.open = false;
        });
        setKatheryneLine('“A wise traveler always checks the guild’s terms first!”');
      });
    });

    if (faqList && items.length) {
      const searchInput = el('input', {
        type: 'search',
        id: 'faqSearch',
        placeholder: 'Search FAQ (e.g., refund, inclusions, code)...',
        'aria-label': 'Search frequently asked questions',
        style: 'margin-bottom: .85rem;'
      });
      const noMatch = el('p', {
        class: 'lead',
        hidden: '',
        style: 'font-size: .9rem; margin-top: .5rem;'
      });
      const askLink = el('button', {
        type: 'button',
        class: 'linkbtn',
        text: 'Ask this in the inquiry form →'
      });

      noMatch.append('No matching FAQ found. ', askLink);
      faqList.parentNode.insertBefore(searchInput, faqList);
      faqList.after(noMatch);

      searchInput.addEventListener('input', () => {
        const term = searchInput.value.trim().toLowerCase();
        let visibleCount = 0;

        items.forEach((detail) => {
          const match = !term || detail.textContent.toLowerCase().includes(term);
          detail.hidden = !match;
          if (match) {
            visibleCount++;
            if (term) detail.open = true;
          }
        });

        noMatch.hidden = visibleCount > 0;
        if (visibleCount === 0) {
          setKatheryneLine('“Hmm, that isn’t in our handbook—send us a direct inquiry!”');
        }
      });

      askLink.addEventListener('click', () => {
        if (!msgField) return;
        msgField.value = searchInput.value.trim();
        msgField.dispatchEvent(new Event('input'));
        msgField.focus();
      });
    }

    if (msgField) {
      const counter = el('small', {
        style: 'display:block; text-align:right; color:#b8d5d0; margin-top:.25rem; font-size:.78rem;',
        text: '0 / 1000 characters'
      });
      msgField.insertAdjacentElement('afterend', counter);

      msgField.addEventListener('input', () => {
        const len = msgField.value.length;
        counter.textContent = `${len} / 1000 characters`;
        counter.style.color = len > 900 ? '#ffb4ab' : '#b8d5d0';
      });
    }
  }


  /* ========================================================================
     7. REGION PAGES: SPOTS DECK, TRIP BUNDLE, LIGHTBOX & WIDGETS
     ======================================================================== */
  function initSpotsDeck() {
    const list = $('.spots');
    if (!list) return;

    const cards = $$('.spot', list);
    if (cards.length < 2) return;

    const wrap = el('div', { class: 'spots-deck-wrap' });
    list.parentNode.insertBefore(wrap, list);
    wrap.append(list);

    let activeIndex = 0;

    const dotsWrap = el('div', { class: 'spots-dots', role: 'tablist', 'aria-label': 'Featured stop slides' });
    const dots = cards.map((card, i) => {
      const title = ($('h4', card) || {}).textContent || `Stop ${i + 1}`;
      const dot = el('button', {
        type: 'button',
        class: 'spots-dot',
        'aria-label': `Show ${title}`
      });
      dot.addEventListener('click', () => goTo(i));
      dotsWrap.append(dot);
      return dot;
    });

    const prevBtn = el('button', { type: 'button', class: 'btn sm alt', text: '← Prev' });
    const nextBtn = el('button', { type: 'button', class: 'btn sm', text: 'Next stop →' });
    const nav     = el('div', { class: 'spots-nav' }, [
      dotsWrap,
      el('div', { class: 'spots-btns' }, [prevBtn, nextBtn])
    ]);
    wrap.append(nav);

    function render() {
      const total = cards.length;
      cards.forEach((card, i) => {
        const offset = (i - activeIndex + total) % total;
        card.dataset.pos = offset <= 3 ? String(offset) : 'hidden';
        card.setAttribute('aria-hidden', offset === 0 ? 'false' : 'true');
      });

      dots.forEach((dot, i) => {
        if (i === activeIndex) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
    }

    function goTo(index) {
      const total = cards.length;
      activeIndex = (index + total) % total;
      render();
    }

    cards.forEach((card, i) => {
      card.addEventListener('click', () => {
        if (i !== activeIndex) goTo(i);
      });
    });

    prevBtn.addEventListener('click', () => goTo(activeIndex - 1));
    nextBtn.addEventListener('click', () => goTo(activeIndex + 1));

    render();
  }

  function initTripBundleAndFoods() {
    const foodsBox = $('.morephotos');
    const incBox   = $('.inc');
    const itinDays = $$('main details:not(.morephotos)');

    if (foodsBox && incBox && itinDays.length) {
      const masterWrap = el('details', { class: 'trip-bundle', open: '' });
      const summaryBar = el('summary', { class: 'trip-bundle-head' }, [
        el('div', {}, [
          el('strong', { text: 'Trip Details: Foods, Itinerary & Inclusions' }),
          el('small', {
            style: 'display:block; color:var(--mute); font-weight:400; margin-top:.15rem;',
            text: `Includes ${$$('.food-item', foodsBox).length} regional dishes, ${itinDays.length}-day itinerary, and package inclusions`
          })
        ]),
        el('span', { class: 'btn sm alt bundle-toggle-label', text: 'Hide details' })
      ]);

      const bundleBody = el('div', { class: 'trip-bundle-body' });
      foodsBox.parentNode.insertBefore(masterWrap, foodsBox);
      masterWrap.append(summaryBar, bundleBody);
      bundleBody.append(foodsBox);

      const possibleItinH = itinDays[0].previousElementSibling;
      if (possibleItinH && /^H[2-4]$/.test(possibleItinH.tagName)) {
        bundleBody.append(possibleItinH);
      }
      itinDays.forEach((day) => bundleBody.append(day));
      bundleBody.append(incBox);

      const badge = $('.bundle-toggle-label', summaryBar);
      masterWrap.addEventListener('toggle', () => {
        badge.textContent = masterWrap.open ? 'Hide details' : 'Open details';
      });
    }

    // Foods Lightbox Modal
    $$('.morephotos .food-item').forEach((item) => {
      const thumb   = $('.th', item);
      const caption = ($('figcaption', item) || {}).textContent || 'Local Specialty';
      if (!thumb) return;

      thumb.style.cursor = 'zoom-in';
      thumb.setAttribute('role', 'button');
      thumb.setAttribute('tabindex', '0');
      thumb.setAttribute('aria-label', `Preview ${caption}`);

      const openFood = () => {
        const bg = thumb.style.getPropertyValue('--img');
        const preview = el('div', {
          style: `height: 280px; border-radius: 6px; margin-bottom: .75rem; background: ${bg} center / cover no-repeat, #0e5a6b;`
        });
        Modal.open({
          title: caption,
          body: [
            preview,
            el('p', { text: 'Featured regional dish included in local culinary stops during your expedition.' })
          ]
        });
      };

      thumb.addEventListener('click', openFood);
      thumb.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openFood();
        }
      });
    });

    // Itinerary Expand / Collapse All
    const allDetails = $$('main details:not(.morephotos):not(.trip-bundle)');
    if (allDetails.length > 1) {
      allDetails.forEach((d) => d.classList.add('itin-day'));

      const itinHeading = allDetails[0].previousElementSibling;
      if (itinHeading && /^H[2-4]$/.test(itinHeading.tagName)) {
        const headerBar = el('div', { class: 'bar', style: 'margin: 1.25rem 0 .6rem;' });
        const toggleAll = el('button', { type: 'button', class: 'linkbtn', text: 'Expand all days' });
        itinHeading.style.margin = '0';
        itinHeading.parentNode.insertBefore(headerBar, itinHeading);
        headerBar.append(itinHeading, toggleAll);

        toggleAll.addEventListener('click', () => {
          const shouldOpen = allDetails.some((d) => !d.open);
          allDetails.forEach((d) => { d.open = shouldOpen; });
          toggleAll.textContent = shouldOpen ? 'Collapse all' : 'Expand all days';
        });
      }
    }
  }

  function initDeparturesAndSidebarWidgets() {
    const depSelect = $('#dep');
    if (!depSelect) return;

    const depTable = $$('main table').find((t) => /Season/i.test(t.textContent));
    if (!depTable) return;

    depTable.classList.add('dep-table');
    const tbody = $('tbody', depTable);

    const syncActiveRow = () => {
      const selectedDate = depSelect.selectedOptions[0]?.dataset.date || depSelect.value;
      $$('tr', tbody).forEach((row) => {
        const dateCell = $('td', row);
        const isMatch  = dateCell && (dateCell.dataset.date === selectedDate || dateCell.textContent.trim() === selectedDate);
        row.classList.toggle('is-selected', isMatch);
      });
    };

    const tableWrap     = depTable.closest('.scroll') || depTable;
    const currentNation = ($('#pk') && $('#pk').selectedOptions[0]?.textContent.split('–')[0].trim()) || 'Fontaine';
    const currentPkg    = PACKAGE_LIST.find((p) => currentNation.includes(p.nation)) || PACKAGES.fontaine;

    const checklistCard = el('div', { class: 'card mt region-filler-card' }, [
      el('h3', { text: `${currentPkg.nation} Packing Checklist` }),
      el('p', {
        class: 'lead',
        style: 'font-size:.88rem; margin-bottom:.6rem;',
        text: 'Tap items to check off what you already have ready:'
      }),
      el('ul', { class: 'pack-list' }, currentPkg.packingTips.map((item, idx) => {
        const cbId = 'pack-' + idx;
        return el('li', { class: 'check' }, [
          el('input', { type: 'checkbox', id: cbId }),
          el('label', { for: cbId, text: item })
        ]);
      }))
    ]);

    tableWrap.after(checklistCard);

    tbody.addEventListener('click', (event) => {
      const row = event.target.closest('tr[data-slot-id]');
      if (!row || row.getAttribute('aria-disabled') === 'true') return;
      depSelect.value = row.dataset.slotId;
      depSelect.dispatchEvent(new Event('change', { bubbles: true }));
      syncActiveRow();
      depSelect.focus();
    });

    depSelect.addEventListener('change', syncActiveRow);
    syncActiveRow();
  }


  /* ========================================================================
     8. REGION PAGES: BOOKING SIDEBAR STACK, MODAL & CALCULATOR
     ======================================================================== */
  function initBookingForm() {
    let form = $('#bookForm');
    const homeTemplate = $('#bookingFormTemplate');
    const homeMode = !form && Boolean(homeTemplate);
    if (homeMode) {
      form = homeTemplate.content.firstElementChild.cloneNode(true);
      document.body.append(form);
    }
    if (!form) return;

    const initialOption = $('#pk', form)?.selectedOptions[0];
    const initialCode = initialOption?.dataset.packageCode;
    const initialPkg = window.SNE.livePackages?.find((pkg) => pkg.code === initialCode)
      || PACKAGES[$('#pk', form)?.value]
      || PACKAGES.natlan;

    const parentCard = homeMode ? null : form.closest('.card');
    if (parentCard && parentCard !== form) {
      parentCard.classList.remove('card');
    }

    const bookModal = el('dialog', { class: 'modal booking-modal', 'aria-labelledby': 'bookModalTitle' });
    const bookModalClose = el('button', {
      type: 'button',
      class: 'modal-x',
      'aria-label': 'Close booking form',
      text: '×'
    });
    const bookModalBox = el('div', { class: 'modal-box' }, [bookModalClose]);
    bookModal.append(bookModalBox);
    document.body.append(bookModal);

    if (parentCard) {
      const promoCard = el('div', { class: 'card book-launcher-card' }, [
        el('p', { class: 'about-kicker', text: 'Reserve your slots' }),
        el('h2', { text: `Ready for ${initialPkg.nation}?` }),
        el('p', {
          class: 'lead',
          style: 'font-size:.92rem;',
          text: 'Select your departure date, group size, add-ons, and payment plan in one quick step.'
        }),
        el('div', { class: 'launcher-price-box' }, [
          el('span', { class: 'launcher-price-label', text: 'Starting rate' }),
          el('div', { class: 'price' }, [
            document.createTextNode(`${peso(initialPkg.base)} `),
            el('small', { text: '/ person' })
          ])
        ]),
        el('ul', { class: 'launcher-perks' }, [
          el('li', { text: '✓ Live departure slots & instant quote' }),
          el('li', { text: '✓ Pay in full, ₱5,000 deposit, or split in 3' }),
          el('li', { text: '✓ GCash, Maya, Card, or bank transfer' })
        ]),
        el('button', {
          type: 'button',
          class: 'btn block',
          id: 'openBookingModalBtn',
          text: 'Book this trip →'
        }),
        el('a', {
          href: 'index.html#inquiry',
          class: 'btn alt block',
          style: 'margin-top:.55rem;',
          text: 'Have questions? Send an inquiry'
        })
      ]);

      const directorTipCard = el('div', { class: 'card side-advisory', style: 'margin-top:0;' }, [
        el('strong', { text: '✦ Director’s Field Note' }),
        el('p', { text: initialPkg.directorTip })
      ]);

      const snapshotCard = el('div', { class: 'card region-filler-card' }, [
        el('h3', { text: 'Trip Snapshot' }),
        el('dl', { class: 'snapshot-list' }, [
          el('div', {}, [el('dt', { text: 'Package Code' }), el('dd', { text: initialPkg.code })]),
          el('div', {}, [el('dt', { text: 'Group Limit' }),  el('dd', { text: 'Up to 20 travelers' })]),
          el('div', {}, [el('dt', { text: 'Confirmation' }), el('dd', { text: 'Instant slot hold' })]),
          el('div', {}, [el('dt', { text: 'Support' }),      el('dd', { text: '24/7 Guild Assistance' })])
        ])
      ]);

      const sidebarStack = el('div', { class: 'book-sidebar-stack' }, [
        promoCard,
        directorTipCard,
        snapshotCard
      ]);
      form.parentNode.insertBefore(sidebarStack, form);
    }
    bookModalBox.append(form);

    const bookingHeading = parentCard ? $('#bk', parentCard) : null;
    if (bookingHeading) bookingHeading.remove();

    let lastBookingTrigger = null;
    const openBookingModal = (trigger) => {
      lastBookingTrigger = trigger || $('#openBookingModalBtn') || document.activeElement;
      document.body.classList.add('modal-open');
      if (typeof bookModal.showModal === 'function') bookModal.showModal();
      else bookModal.setAttribute('open', '');
      $('#pk')?.focus();
    };

    const closeBookingModal = () => {
      if (typeof bookModal.close === 'function') bookModal.close();
      else bookModal.removeAttribute('open');
      document.body.classList.remove('modal-open');
      if (lastBookingTrigger && typeof lastBookingTrigger.focus === 'function') lastBookingTrigger.focus();
    };

    const launcher = $('#openBookingModalBtn');
    if (launcher) launcher.addEventListener('click', () => openBookingModal(launcher));
    bookModalClose.addEventListener('click', closeBookingModal);
    bookModal.addEventListener('click', (e) => {
      if (e.target === bookModal) closeBookingModal();
    });
    bookModal.addEventListener('close', () => {
      document.body.classList.remove('modal-open');
      if (lastBookingTrigger && typeof lastBookingTrigger.focus === 'function') lastBookingTrigger.focus();
    });

    $$('a[href="#bookForm"], a[href="#book"]').forEach((anchor) => {
      anchor.addEventListener('click', (e) => {
        e.preventDefault();
        openBookingModal(anchor);
      });
    });
    const packageList = $('#pkgListWrap');
    if (packageList) {
      packageList.addEventListener('click', (event) => {
        const button = event.target.closest('[data-book-package]');
        if (!button) return;
        const key = button.dataset.bookPackage;
        const option = Array.from(pkSelect.options).find((candidate) =>
          candidate.value === key || candidate.dataset.packageCode === key
        );
        if (option && !option.disabled) {
          pkSelect.value = option.value;
          pkSelect.dispatchEvent(new Event('change', { bubbles: true }));
        }
        openBookingModal(button);
      });
    }

    // 2. Calculator & Validation Logic
    const pkSelect   = $('#pk');
    const depSelect  = $('#dep');
    const tierSelect = $('#tier');
    const addons     = $$('.check input[type="checkbox"]', form);
    const summary    = $('.sum', form);
    const passengerFields = $('#passengerInputs', form);
    let passengerDrafts = [];

    function currentPassengerDrafts() {
      return $$('.sne-passenger-entry', passengerFields).map((fieldset, index) => {
        const ids = passengerFieldIds(index);
        return {
          firstName: $('#' + ids.firstName, fieldset).value,
          lastName: $('#' + ids.lastName, fieldset).value,
          dob: $('#' + ids.dob, fieldset).value,
          idNumber: $('#' + ids.idNumber, fieldset).value,
          emergencyName: $('#' + ids.emergencyName, fieldset).value,
          emergencyPhone: $('#' + ids.emergencyPhone, fieldset).value,
          diet: $('#' + ids.diet, fieldset).value
        };
      });
    }

    function passengerFieldIds(index) {
      return index === 0
        ? { firstName: 'gnFirst', lastName: 'gnLast', dob: 'paxDob', idNumber: 'pp', emergencyName: 'ec', emergencyPhone: 'ep', diet: 'diet' }
        : {
            firstName: 'paxFirst' + index, lastName: 'paxLast' + index, dob: 'paxDob' + index,
            idNumber: 'paxId' + index, emergencyName: 'paxEmergencyName' + index,
            emergencyPhone: 'paxEmergencyPhone' + index, diet: 'paxDiet' + index
          };
    }

    function travelerTypes() {
      const count = (selector, minimum) => {
        const parsed = toInt($(selector, form).value);
        return Math.max(minimum, Math.min(MAX_TRAVELERS, Number.isNaN(parsed) ? minimum : parsed));
      };
      const types = [];
      [['adult', count('#ad', 1)], ['child', count('#ch', 0)], ['infant', count('#in', 0)]]
        .forEach(([type, total]) => {
          for (let i = 0; i < total && types.length < MAX_TRAVELERS; i++) types.push(type);
        });
      return types;
    }

    function renderPassengerFields() {
      if (!passengerFields) return;
      const current = currentPassengerDrafts();
      if (current.length) passengerDrafts = current;
      const types = travelerTypes();
      const makeInput = (id, label, value, type) => {
        const input = el('input', { id, type });
        input.value = value || '';
        if (type === 'date') input.max = window.SNE.helpers.todayIso();
        return el('div', {}, [el('label', { for: id, text: label }), input]);
      };
      passengerFields.replaceChildren(...types.map((type, index) => {
        const ids = passengerFieldIds(index);
        const person = passengerDrafts[index] || {};
        const lead = index === 0;
        const fieldset = el('fieldset', { class: 'sne-passenger-entry' }, [
          el('legend', { text: 'Traveler ' + (index + 1) + ' · ' + type[0].toUpperCase() + type.slice(1) }),
          el('div', { class: 'f2' }, [
            makeInput(ids.firstName, 'First name (as on ID)', person.firstName, 'text'),
            makeInput(ids.lastName, 'Last name', person.lastName, 'text')
          ]),
          el('div', { class: 'f2' }, [
            makeInput(ids.dob, 'Date of birth (optional)', person.dob, 'date'),
            makeInput(ids.idNumber, 'ID or passport number' + (lead ? '' : ' (optional)'), person.idNumber, 'text')
          ]),
          el('div', { class: 'f2' }, [
            makeInput(ids.emergencyName, 'Emergency contact name' + (lead ? '' : ' (optional)'), person.emergencyName, 'text'),
            makeInput(ids.emergencyPhone, 'Emergency contact number' + (lead ? '' : ' (optional)'), person.emergencyPhone, 'tel')
          ])
        ]);
        if (ids.emergencyPhone) $('#' + ids.emergencyPhone, fieldset).setAttribute('inputmode', 'tel');
        const diet = el('textarea', { id: ids.diet, rows: '2', maxlength: '200' });
        diet.value = person.diet || '';
        fieldset.append(el('label', { for: ids.diet, text: 'Dietary restrictions (optional)' }), diet);
        return fieldset;
      }));
    }

    function collectPassengerDetails() {
      return $$('.sne-passenger-entry', passengerFields).map((fieldset, index) => {
        const ids = passengerFieldIds(index);
        return {
          firstName: $('#' + ids.firstName, fieldset).value.trim(),
          lastName: $('#' + ids.lastName, fieldset).value.trim(),
          dob: $('#' + ids.dob, fieldset).value,
          idNumber: $('#' + ids.idNumber, fieldset).value.trim(),
          emergencyName: $('#' + ids.emergencyName, fieldset).value.trim(),
          emergencyPhone: $('#' + ids.emergencyPhone, fieldset).value.trim(),
          diet: $('#' + ids.diet, fieldset).value.trim()
        };
      });
    }

    function validateAdditionalPassengers(passengers) {
      for (let index = 1; index < passengers.length; index++) {
        const person = passengers[index];
        const ids = passengerFieldIds(index);
        const checksForPerson = [
          [ids.firstName, checks.firstName(person.firstName)],
          [ids.lastName, checks.lastName(person.lastName)],
          [ids.dob, person.dob && person.dob > window.SNE.helpers.todayIso() ? 'Date of birth cannot be in the future.' : ''],
          [ids.idNumber, person.idNumber && !window.SNE.helpers.isValidIdNumber(person.idNumber) ? 'Enter a valid ID or passport number.' : ''],
          [ids.emergencyName, person.emergencyName && !/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/.test(person.emergencyName) ? 'Use letters only for the emergency contact name.' : ''],
          [ids.emergencyPhone, person.emergencyPhone && !window.SNE.helpers.isValidContactPhone(person.emergencyPhone) ? 'Enter a valid emergency contact number.' : ''],
          [ids.diet, person.diet.length > 200 ? 'Keep dietary notes under 200 characters.' : '']
        ];
        const failedCheck = checksForPerson.find(([, message]) => message);
        if (failedCheck) {
          showBookingAlert('Traveler ' + (index + 1) + ': ' + failedCheck[1]);
          $('#' + failedCheck[0], passengerFields).focus();
          return false;
        }
      }
      return true;
    }

    renderPassengerFields();

    function readState() {
      const selectedPackageCode = pkSelect.selectedOptions[0]?.dataset.packageCode;
      const pkg = window.SNE.livePackages?.find((item) => item.code === selectedPackageCode)
        || PACKAGES[pkSelect.value];
      const depOption  = depSelect.selectedOptions[0];
      const dep        = {
        slotId: depOption?.dataset.slotId || '',
        date: depOption?.dataset.date || '',
        label: depOption?.dataset.label || depOption?.textContent.trim() || 'Select a departure',
        season: depOption?.dataset.season || 'Regular',
        slots: Number(depOption?.dataset.slots || 0),
        fare: depOption && depOption.dataset.fare ? Number(depOption.dataset.fare) : null,
        bookable: Boolean(depOption && depOption.dataset.bookable === 'true')
      };
      const adults     = toInt($('#ad').value);
      const children   = toInt($('#ch').value);
      const infants    = toInt($('#in').value);
      const tierOption = tierSelect.options[tierSelect.selectedIndex];

      const chosenAddons = addons
        .filter((box) => box.checked)
        .map((box) => ({
          label: $('label[for="' + box.id + '"]', form).textContent.replace(/\s*\(.*\)\s*$/, ''),
          price: Number(box.dataset.price)
        }));

      return {
        pkg,
        dep,
        adults:    isNaN(adults)   ? 0 : adults,
        children:  isNaN(children) ? 0 : children,
        infants:   isNaN(infants)  ? 0 : infants,
        tierName:  tierOption.text.replace(/\s*\(.*\)\s*$/, ''),
        tierPrice: Number(tierSelect.value),
        tier: { '0': 'standard', '1800': 'comfort', '3500': 'premium' }[tierSelect.value] || 'standard',
        addons:    chosenAddons,
        plan:      ($('input[name="plan"]:checked', form) || {}).value || 'full',
        method:    ($('input[name="m"]:checked', form) || {}).value || 'gcash'
      };
    }

    function quote(s) {
      const season      = s.dep.fare === null ? (s.dep.season === 'Peak' ? s.pkg.peak : s.pkg.base) : s.dep.fare;
      const adultFare   = season + s.tierPrice;
      const childFare   = Math.round(adultFare * CHILD_RATE);
      const addonsTotal = s.addons.reduce((sum, a) => sum + a.price, 0);
      const total       = s.adults * adultFare + s.children * childFare + addonsTotal;

      let dueNow = total;
      if (s.plan === 'deposit') dueNow = Math.min(DEPOSIT, total);
      if (s.plan === 'split')   dueNow = Math.ceil(total / 3);

      return { adultFare, childFare, addonsTotal, total, dueNow, balance: total - dueNow };
    }

    function renderSummary() {
      const s = readState();
      const q = quote(s);

      $('h3', summary).textContent =
        `Price summary: ${s.pkg.nation}, ${plural(s.adults, 'adult')}` +
        (s.children ? ` + ${plural(s.children, 'child', 'children')}` : '');

      const row = (label, value, extraClass) =>
        el('div', { class: 'row' + (extraClass ? ' ' + extraClass : '') }, [
          el('span', { text: label }),
          el('span', { text: value })
        ]);

      const notes = [];
      if (s.tierPrice) notes.push(s.tierName);
      if (s.dep.season === 'Peak') notes.push('peak');

      const tierNote = notes.length ? ` (${notes.join(', ')})` : '';
      const rows = [
        row(`${plural(s.adults, 'adult')} × ${peso(q.adultFare)}${tierNote}`, peso(s.adults * q.adultFare))
      ];

      if (s.children) rows.push(row(`${plural(s.children, 'child', 'children')} × ${peso(q.childFare)}`, peso(s.children * q.childFare)));
      if (s.infants)  rows.push(row(`${plural(s.infants, 'infant')} (free)`, peso(0)));

      if (s.addons.length) s.addons.forEach((a) => rows.push(row(a.label, peso(a.price))));
      else rows.push(row('Add-ons', peso(0)));

      rows.push(row('Total', peso(q.total), 'tot'));

      $$('.row', summary).forEach((old) => old.remove());
      summary.append(...rows);
    }

    form.addEventListener('input', (event) => {
      if (['ad', 'ch', 'in'].includes(event.target.id)) renderPassengerFields();
      renderSummary();
    });
    form.addEventListener('change', (event) => {
      if (['ad', 'ch', 'in'].includes(event.target.id)) renderPassengerFields();
      renderSummary();
    });

    let validator;

    const rules = [
      {
        field: '#dep',
        deps: ['#ad', '#ch', '#pk'],
        check: () => {
          const s = readState();
          const seatsNeeded = s.adults + s.children;
          if (!s.dep.slotId || !s.dep.bookable) return 'Choose an open departure from live availability.';
          if (seatsNeeded > s.dep.slots) {
            return `Only ${plural(s.dep.slots, 'seat')} left on ${s.dep.label}, but you need ${seatsNeeded}. Pick another date or reduce travelers.`;
          }
          return '';
        }
      },
      {
        field: '#ad',
        deps: ['#ch', '#in'],
        check: (value) => {
          const n = toInt(value);
          if (isNaN(n))          return 'Enter the number of adults (at least 1).';
          if (n < 1)             return 'At least 1 adult must travel.';
          if (n > MAX_TRAVELERS) return `A booking can have up to ${MAX_TRAVELERS} adults. Send an inquiry for larger groups.`;
          if (n + toInt($('#ch').value || 0) + toInt($('#in').value || 0) > MAX_TRAVELERS) return `A booking can have up to ${MAX_TRAVELERS} travelers.`;
          return '';
        }
      },
      {
        field: '#ch',
        deps: ['#ad'],
        check: (value) => {
          const n = toInt(value);
          if (isNaN(n))          return 'Enter 0 if no children are travelling.';
          if (n > MAX_TRAVELERS) return 'That is more than a departure can hold.';
          return '';
        }
      },
      {
        field: '#in',
        deps: ['#ad'],
        check: (value) => {
          const n = toInt(value);
          if (isNaN(n)) return 'Enter 0 if no infants are travelling.';
          if (n > toInt($('#ad').value)) return 'Each infant must travel with an adult (infants cannot exceed adults).';
          return '';
        }
      },
      { field: '#gnFirst', check: checks.firstName },
      { field: '#gnLast',  check: checks.lastName },
      {
        field: '#pp',
        check: (value) => {
          if (!value) return 'Please enter your ID or passport number.';
          return window.SNE.helpers.isValidIdNumber(value)
            ? ''
            : 'Use 4–30 letters or numbers (dashes allowed).';
        }
      },
      {
        field: '#ec',
        check: (value) => {
          if (!value) return 'Please enter an emergency contact name.';
          return value.length >= 2 && /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/.test(value)
            ? ''
            : 'Use letters only.';
        }
      },
      { field: '#ep', check: checks.phone },
      {
        field: '#diet',
        check: (value) => (value.length > 200 ? 'Please keep dietary notes under 200 characters.' : '')
      }
    ];

    const showBookingAlert = (message, needsLogin) => {
      let box = $('.booking-alert', form);
      if (!box) {
        box = el('div', { class: 'form-alert booking-alert', role: 'alert', tabindex: '-1' });
        const submit = $('[type="submit"]', form);
        submit.parentNode.insertBefore(box, submit);
      }
      box.replaceChildren(el('p', { text: message }));
      if (needsLogin) box.append(el('a', { href: 'index.html#account', class: 'linkbtn', text: 'Sign in or create an account' }));
      box.focus();
    };

    validator = createValidator(form, rules, () => {
      (async () => {
        const s = readState();
        const q = quote(s);
        const submit = $('[type="submit"]', form);
        const idleText = submit.textContent;
        submit.disabled = true;
        submit.textContent = 'Submitting…';
        $('.booking-alert', form)?.remove();

        try {
          const session = await window.SNE.api.session();
          if (!session || session.role !== 'customer') {
            showBookingAlert('Sign in with a customer account before submitting a booking.', true);
            return;
          }

          const addonCodes = addons.map((box) => box.checked ? ({
            a1: 'airport',
            a2: 'extra-night',
            a3: 'single-occupancy'
          })[box.id] : null).filter(Boolean);
          const passengers = collectPassengerDetails();
          if (!validateAdditionalPassengers(passengers)) return;
          const firstName = passengers[0].firstName;
          const lastName = passengers[0].lastName;
          const booking = await window.SNE.api.createBooking({
            packageCode: s.pkg.code,
            slotId: s.dep.slotId,
            tier: s.tier,
            adults: s.adults,
            children: s.children,
            infants: s.infants,
            addons: addonCodes,
            paymentPlan: s.plan,
            paymentMethod: s.method,
            passengers
          });

          closeBookingModal();
          const travelers = [plural(s.adults, 'adult')];
          if (s.children) travelers.push(plural(s.children, 'child'));
          if (s.infants) travelers.push(plural(s.infants, 'infant'));
          const planNames = { full: 'Pay in full', deposit: `${peso(DEPOSIT)} deposit`, split: 'Split in 3' };
          const methodNames = { gcash: 'GCash', maya: 'Maya', card: 'Card', bank_transfer: 'Bank transfer' };

          Modal.open({
            title: 'Booking created',
            body: [
              el('p', { text: `Thank you, ${firstName}. Your booking and passenger details have been saved.` }),
              summaryList([
                ['Booking reference', booking.ref],
                ['Invoice reference', booking.invoice],
                ['Package', `${s.pkg.nation}: ${s.pkg.name} (${s.pkg.code})`],
                ['Departure', `${s.dep.label}${s.dep.season === 'Peak' ? ' (peak)' : ''}`],
                ['Tier', s.tierName],
                ['Travelers', travelers.join(', ')],
                ['Add-ons', s.addons.length ? s.addons.map((a) => a.label).join(', ') : 'None'],
                ['Total', peso(q.total)],
                ['Payment request', `${planNames[s.plan]} via ${methodNames[s.method]} · ${peso(q.dueNow)}`]
              ]),
              el('p', { class: 'notice sm', text: 'No payment is processed online. The selected payment amount is pending agency verification.' }),
              el('a', { href: 'index.html#my-bookings', class: 'btn', text: 'View my bookings' })
            ],
            onClose: () => {
              validator.reset();
              renderSummary();
              if (window.SNE.refreshAvailability) window.SNE.refreshAvailability();
            }
          });
        } catch (err) {
          showBookingAlert(err.message || 'The booking could not be saved. Please try again.');
        } finally {
          submit.disabled = false;
          submit.textContent = idleText;
        }
      })();
    });

    renderSummary();
  }


  /* ========================================================================
     9. START-UP INITIALIZATION
     ======================================================================== */
  // Global
  initScrollCompass();

  // Landing Page (index.html)
  initSavedPersistence();
  initPackageCollapse();
  initPackageFilter();
  initBookingDocPreviews();
  initInquiryForm();
  initFaqAndKatheryne();

  // Region Pages
  initSpotsDeck();
  initTripBundleAndFoods();
  initDeparturesAndSidebarWidgets();
  initBookingForm();

})();

/* ---- live-availability.js ---- */
/* ==========================================================================
   Seven Nations Expedition: Live Availability (live-availability.js)
   Connects the homepage package filter and the region booking forms to
   live slot data from SNE.api. Non-destructive: it annotates the existing
   markup and never changes the filter logic in main.js.
   Requires sne-data.js and sne-ui.js (loaded before this file).
   ========================================================================== */
(function () {
  'use strict';

  const SNE = window.SNE;
  const UI = window.SNEUI;
  if (!SNE || !UI) return;

  const { $, $$, el, fmtDate, fmtPeso } = UI;
  const REFRESH_MS = 60000;
  const LOW_SEATS = 3;

  /* Region-page package keys (#pk) and homepage nation names -> package codes */
  const PK_TO_CODE = {
    mond: 'MOND-01', liyue: 'LIYU-02', inazuma: 'INAZ-03', sumeru: 'SUME-04',
    fontaine: 'FONT-05', natlan: 'NATL-06', snezhnaya: 'SNEZ-07'
  };
  const NATION_TO_CODE = {
    Mondstadt: 'MOND-01', Liyue: 'LIYU-02', Inazuma: 'INAZ-03', Sumeru: 'SUME-04',
    Fontaine: 'FONT-05', Natlan: 'NATL-06', Snezhnaya: 'SNEZ-07'
  };

  const FILTER_STYLES = ['Nature', 'Culinary', 'Culture', 'Adventure', 'Leisure', 'Winter'];

  function seatText(n) {
    return n + (n === 1 ? ' seat' : ' seats');
  }

  function budgetBand(price) {
    return price < 15000 ? 'low' : (price <= 20000 ? 'mid' : 'high');
  }

  function packageDescription(pkg) {
    const description = String(pkg.description || '');
    if (description.startsWith('Tour package:')) return 'Tour package: ' + pkg.name;
    return description.replace(/\b\d+D\d+N\b/g, pkg.dur);
  }

  function createHomeCard(pkg) {
    const savedId = 's-package-' + pkg.code.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const style = FILTER_STYLES.includes(pkg.style) ? pkg.style : 'Adventure';
    const picture = el('div', { class: 'pic' }, [
      el('span', { text: pkg.nation }),
      el('input', { type: 'checkbox', id: savedId, class: 'toggle' }),
      el('label', {
        class: 'save',
        for: savedId,
        'aria-label': 'Save ' + pkg.nation + ' package',
        text: '♥'
      })
    ]);
    const tags = el('div', { class: 'tags' }, [
      el('span', { class: 'tag', text: pkg.dur }),
      el('span', { class: 'tag', text: style }),
      el('span', { class: 'tag', text: pkg.code }),
      el('span', { class: 'tag', text: 'Availability loading' })
    ]);
    const price = el('div', { class: 'price' }, [
      document.createTextNode(fmtPeso(pkg.base) + ' '),
      el('small', { text: 'per person' })
    ]);
    const book = el('button', {
      type: 'button',
      class: 'btn sm alt book-now',
      'data-book-package': pkg.code,
      text: 'Book'
    });
    const body = el('div', { class: 'body' }, [
      el('h3', { text: pkg.name }),
      tags,
      el('p', { text: packageDescription(pkg) || 'Explore this expedition and check live departure availability.' }),
      el('div', { class: 'buy' }, [
        price,
        el('a', { href: 'index.html#inquiry', class: 'btn sm', text: 'Ask about details' }),
        book
      ])
    ]);
    const card = el('article', {
      class: 'pkg',
      'data-package-code': pkg.code,
      'data-nation': pkg.nation,
      'data-bud': budgetBand(Number(pkg.base)),
      'data-dur': pkg.dur,
      'data-style': style,
      'data-active': String(Boolean(pkg.active))
    }, [picture, body]);
    window.SNE.restoreSavedPackage?.(card);
    return card;
  }

  function renderHomePackages(packages) {
    window.SNE.livePackages = packages;
    const packageByCode = new Map(packages.map((pkg) => [pkg.code, pkg]));
    const cardsByCode = new Map();
    const list = $('#pkgListWrap');
    $$('.pkg').forEach((card) => {
      const code = card.dataset.packageCode || NATION_TO_CODE[card.dataset.nation];
      if (code) {
        card.dataset.packageCode = code;
        cardsByCode.set(code, card);
      }
    });

    packages.forEach((pkg) => {
      let card = cardsByCode.get(pkg.code);
      if (!card && pkg.active && list) {
        card = createHomeCard(pkg);
        cardsByCode.set(pkg.code, card);
      }
      if (!card) return;
      const base = Number(pkg.base != null ? pkg.base : pkg.base_price);
      const body = $('.body', card);
      const tags = $$('.tag', card);
      card.dataset.active = String(Boolean(pkg.active));
      card.dataset.nation = pkg.nation;
      card.dataset.dur = pkg.dur;
      card.dataset.bud = budgetBand(base);
      card.hidden = !pkg.active;
      if (tags[0]) tags[0].textContent = pkg.dur;
      if (tags[2]) tags[2].textContent = pkg.code;
      const heading = $('h3', body);
      if (heading) heading.textContent = pkg.name;
      const description = $('p:not(.seats-badge)', body);
      if (description && pkg.description) description.textContent = packageDescription(pkg);
      const imageLabel = $('.pic > span', card);
      if (imageLabel) imageLabel.textContent = pkg.nation;
      const bookingButton = $('.book-now', card);
      if (bookingButton) bookingButton.dataset.bookPackage = pkg.code;
      const price = $('.price', body);
      if (price && Number.isFinite(base)) {
        price.replaceChildren(document.createTextNode(fmtPeso(base) + ' '), el('small', { text: 'per person' }));
      }
      if (list) list.append(card);
    });
    $$('.pkg').forEach((card) => {
      if (!packageByCode.has(card.dataset.packageCode)) {
        card.dataset.active = 'false';
        card.hidden = true;
      }
    });
    const count = packages.filter((pkg) => pkg.active).length;
    const collapseButton = $('#toggleAllPkgs');
    if (collapseButton?.getAttribute('aria-expanded') === 'false') {
      collapseButton.textContent = `Show all ${count} packages`;
    } else if (collapseButton) {
      collapseButton.textContent = 'Collapse list';
    }
  }

  /* Maps a slot to a short status used in labels and badges. */
  function describe(slot) {
    if (!slot) return { text: 'not scheduled', ok: false };
    if (slot.isPast) return { text: 'closed', ok: false };
    if (slot.remaining === 0) return { text: 'sold out', ok: false };
    if (!slot.packageActive || !slot.active || !slot.bookable) return { text: 'not open for booking', ok: false };
    if (slot.remaining <= LOW_SEATS) return { text: seatText(slot.remaining) + ' left', ok: true, low: true };
    return { text: seatText(slot.remaining) + ' open', ok: true, low: false };
  }

  /* ---------- Homepage: package cards ---------- */
  function renderHomeCards(slots) {
    $$('.pkg').forEach((card) => {
      const code = card.dataset.packageCode || NATION_TO_CODE[card.dataset.nation];
      const body = $('.body', card) || card;
      let badge = $('.seats-badge', card);
      if (!badge) {
        badge = el('p', { class: 'seats-badge' });
        body.append(badge);
      }

      const upcoming = slots
        .filter((s) => s.packageCode === code && s.bookable)
        .sort((a, b) => a.date.localeCompare(b.date));
      const next = upcoming.find((s) => s.remaining > 0) || upcoming[0];
      const staleSlotTag = $$('.tag', card).find((tag) => /\d+\s+slots?\s+left/i.test(tag.textContent));

      badge.classList.remove('is-low', 'is-soldout');
      if (!next) {
        badge.textContent = 'No open departures right now.';
        badge.classList.add('is-soldout');
        if (staleSlotTag) staleSlotTag.textContent = 'No open slots';
        return;
      }
      const info = describe(next);
      badge.textContent = 'Next departure ' + fmtDate(next.date) + ' · ' + info.text;
      if (staleSlotTag) staleSlotTag.textContent = seatText(next.remaining) + ' left';
      if (info.low) badge.classList.add('is-low');
      if (!info.ok) badge.classList.add('is-soldout');
    });
  }

  /* ---------- Region pages: departure select in the booking form ---------- */
  function renderRegionForm(slots) {
    const pk = document.getElementById('pk');
    const dep = document.getElementById('dep');
    if (!pk || !dep) return;

    const packages = window.SNE.livePackages || [];
    const packageByCode = new Map(packages.map((pkg) => [pkg.code, pkg]));
    const originalCode = $('.region-hero .tags .tag:nth-child(3)')?.textContent.trim();
    const pagePackage = packageByCode.get(originalCode);
    if (pagePackage) {
      const hero = $('.region-hero');
      const tags = $$('.region-hero .tags .tag');
      const base = Number(pagePackage.base);
      const eyebrow = $('.region-hero .eyebrow');
      const heading = $('.region-hero h1');
      const heroPrice = $('.region-hero .price');
      if (eyebrow) eyebrow.textContent = pagePackage.nation + ' · ' + pagePackage.code;
      if (heading) heading.textContent = pagePackage.name;
      if (tags[0]) tags[0].textContent = pagePackage.dur;
      if (tags[2]) tags[2].textContent = pagePackage.code;
      if (heroPrice) {
        heroPrice.replaceChildren(document.createTextNode(fmtPeso(base) + ' '), el('small', { text: 'per person' }));
      }
      const launchCard = $('.book-launcher-card');
      if (launchCard) {
        const launchHeading = $('h2', launchCard);
        const launchPrice = $('.launcher-price-box .price', launchCard);
        if (launchHeading) launchHeading.textContent = 'Ready for ' + pagePackage.nation + '?';
        if (launchPrice) {
          launchPrice.replaceChildren(document.createTextNode(fmtPeso(base) + ' '), el('small', { text: '/ person' }));
        }
      }
      const checklistTitle = $('.region-filler-card h3');
      if (checklistTitle) checklistTitle.textContent = pagePackage.nation + ' Packing Checklist';
      if (hero) hero.dataset.packageCode = pagePackage.code;
    }

    const currentValue = pk.value;
    Array.from(pk.options).forEach((option) => {
      const code = option.dataset.packageCode || PK_TO_CODE[option.value] || option.value;
      const pkg = packageByCode.get(code);
      if (!pkg) {
        if (PK_TO_CODE[option.value] || option.dataset.packageCode) option.disabled = true;
        return;
      }
      option.dataset.packageCode = pkg.code;
      option.disabled = !pkg.active;
      option.textContent = `${pkg.nation} – ${pkg.name} (${fmtPeso(pkg.base)})`;
    });
    packages.filter((pkg) => pkg.active).forEach((pkg) => {
      let option = Array.from(pk.options).find((candidate) => candidate.dataset.packageCode === pkg.code);
      if (!option) {
        option = new Option('', pkg.code);
        option.dataset.packageCode = pkg.code;
        pk.add(option);
      }
      option.disabled = false;
      option.textContent = `${pkg.nation} – ${pkg.name} (${fmtPeso(pkg.base)})`;
    });
    if (Array.from(pk.options).some((option) => option.value === currentValue)) pk.value = currentValue;

    let note = $('.sne-live-note', dep.parentElement);
    if (!note) {
      note = el('p', { class: 'sne-live-note', role: 'status' });
      dep.parentElement.append(note);
    }

    function refresh() {
      const code = pk.selectedOptions[0]?.dataset.packageCode || PK_TO_CODE[pk.value] || pk.value;
      const currentId = dep.value;
      const departures = slots
        .filter((slot) => slot.packageCode === code)
        .sort((a, b) => a.date.localeCompare(b.date));
      const options = departures.map((slot) => {
        const info = describe(slot);
        const label = fmtDate(slot.date) + (slot.season === 'Peak' ? ' · Peak' : '') + ' · ' + info.text;
        const option = new Option(label, slot.id);
        option.disabled = !info.ok;
        option.dataset.slotId = slot.id;
        option.dataset.date = slot.date;
        option.dataset.label = fmtDate(slot.date);
        option.dataset.season = slot.season || 'Regular';
        option.dataset.slots = String(slot.remaining || 0);
        option.dataset.fare = String(slot.fare || 0);
        option.dataset.bookable = String(Boolean(info.ok));
        return option;
      });
      if (!options.length) {
        const emptyOption = new Option('No departures are scheduled', '');
        emptyOption.disabled = true;
        options.push(emptyOption);
      }
      dep.replaceChildren(...options);
      const preferred = options.find((option) => option.value === currentId && !option.disabled);
      const firstOpen = options.find((option) => !option.disabled && option.value);
      if (preferred || firstOpen) (preferred || firstOpen).selected = true;
      const selectedPackage = packageByCode.get(code);
      const slotsTag = $('.region-hero .tags .tag:nth-child(4)');
      if (slotsTag && selectedPackage) {
        const nextOpen = departures.find((slot) => slot.bookable && slot.remaining > 0);
        slotsTag.textContent = nextOpen ? `${nextOpen.remaining} slots left` : 'No open slots';
      }

      const table = document.querySelector('.region-hero')
        && Array.from(document.querySelectorAll('main table')).find((candidate) => /Season/i.test(candidate.textContent));
      const tbody = table && table.querySelector('tbody');
      if (tbody) {
        tbody.replaceChildren(...departures.map((slot) => {
          const info = describe(slot);
          const row = el('tr', {
            'data-slot-id': slot.id,
            'aria-disabled': String(!info.ok),
            title: info.ok ? `Select ${fmtDate(slot.date)} as your departure` : info.text
          }, [
            el('td', { 'data-date': slot.date, text: fmtDate(slot.date) }),
            el('td', { text: slot.season || 'Regular' }),
            el('td', { text: fmtPeso(slot.fare) }),
            el('td', { text: `${slot.remaining} of ${slot.capacity}` })
          ]);
          return row;
        }));
      }

      note.classList.toggle('is-soldout', !firstOpen);
      note.textContent = firstOpen
        ? 'Seats are checked live. Departures marked sold out or closed cannot be selected.'
        : 'No departures are open for this package right now. Send an inquiry to join the waitlist.';
    }

    if (!pk.dataset.liveBound) {
      pk.dataset.liveBound = 'true';
      pk.addEventListener('change', () => applyAll());
    }
    refresh();
    dep.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* ---------- Loader ---------- */
  let latestSlots = null;
  let latestPackages = null;

  function applyAll() {
    if (!latestSlots) return;
    if ($('.pkg')) renderHomeCards(latestSlots);
    if (document.getElementById('bookForm')) renderRegionForm(latestSlots);
  }

  async function load() {
    try {
      const results = await Promise.all([
        SNE.api.slots({ upcoming: '0' }),
        SNE.api.packages()
      ]);
      latestSlots = results[0];
      latestPackages = results[1];
      SNE.liveSlots = latestSlots;
      renderHomePackages(latestPackages);
      applyAll();
      if (SNE.applyPackageFilters) SNE.applyPackageFilters();
    } catch (err) {
      latestSlots = null;
      SNE.liveSlots = null;
      $$('.seats-badge').forEach((badge) => {
        badge.textContent = 'Live seat counts are unavailable right now.';
        badge.classList.add('is-soldout');
      });
      const note = $('.sne-live-note');
      const dep = document.getElementById('dep');
      if (dep) {
        Array.from(dep.options).forEach((option) => { option.disabled = true; });
        const status = note || el('p', { class: 'sne-live-note', role: 'status' });
        status.textContent = 'Live availability is unavailable right now. Please try again shortly.';
        if (!note) dep.parentElement.append(status);
      }
    }
  }

  SNE.refreshAvailability = load;

  function init() {
    if (!$('.pkg') && !document.getElementById('bookForm')) return;
    load();
    setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/* ---- account.js ---- */
/* ==========================================================================
   Customer login and registration (account.js)
   Client-side validation runs on blur and on submit. The same rules are
   enforced by the data layer, and server field errors map back to inputs.
   ========================================================================== */
(function () {
  'use strict';

  /* Only bind when this portal view exists on the page */
  if (!document.getElementById('view-account')) return;

  const SNE = window.SNE;
  const UI = window.SNEUI;
  if (!SNE || !UI) return;

  const { $, setFieldError, clearFieldErrors, showFormAlert, setBusy, toast, errorMessage, rules } = UI;
  const R = rules;

  function syncAccountNav(session) {
    if (SNE.syncHeaderNavigation) SNE.syncHeaderNavigation(session);
  }

  function renderHomeGuest(message, session) {
    syncAccountNav(session || null);
    $('#homeBookingsGuestMessage').textContent = message || 'Log in to see bookings linked to your traveler account.';
    $('#homeBookingsGuest').hidden = false;
    $('#homeBookingsData').hidden = true;
    $('#homeBookingsError').hidden = true;
  }

  function renderHomeBookings(session, bookings) {
    syncAccountNav(session);
    $('#homeBookingsGuest').hidden = true;
    $('#homeBookingsError').hidden = true;
    $('#homeBookingsData').hidden = false;
    $('#homeBookingCount').textContent = bookings.length + (bookings.length === 1 ? ' reservation on your account.' : ' reservations on your account.');

    const booking = bookings[0];
    $('#homeBookingEmpty').hidden = Boolean(booking);
    $('#homeBookingCard').hidden = !booking;
    if (!booking) return;

    $('#homeBookingPackage').textContent = booking.packageName;
    $('#homeBookingMeta').textContent = booking.nation + ' · Booking ' + booking.ref;
    $('#homeBookingInvoice').textContent = booking.invoice;
    $('#homeBookingDeparture').textContent = UI.fmtDate(booking.departureDate) + (booking.season ? ' · ' + booking.season : '');
    $('#homeBookingTotal').textContent = UI.fmtPeso(booking.total);
    $('#homeBookingPaid').textContent = UI.fmtPeso(booking.amountPaid);
    $('#homeBookingBalance').textContent = UI.fmtPeso(booking.balance);
    $('#homeBookingBadges').replaceChildren(
      UI.statusBadge(booking.status),
      UI.statusBadge(booking.paymentStatus)
    );
  }

  async function refreshHomeBookings() {
    try {
      const session = await SNE.api.session();
      if (!session || session.role !== 'customer') {
        renderHomeGuest(session && session.role === 'director'
          ? 'Sign in with a traveler account to view customer bookings.'
          : null, session);
        return;
      }

      syncAccountNav(session);
      const bookings = await SNE.api.bookings();
      renderHomeBookings(session, bookings);
    } catch (err) {
      $('#homeBookingsGuest').hidden = true;
      $('#homeBookingsData').hidden = true;
      $('#homeBookingsError').textContent = 'Bookings could not be loaded: ' + errorMessage(err);
      $('#homeBookingsError').hidden = false;
    }
  }

  SNE.syncAccountNav = syncAccountNav;
  SNE.homeBookings = {
    refresh: refreshHomeBookings,
    render: renderHomeBookings,
    showGuest: renderHomeGuest
  };
  SNE.onRoute('home', refreshHomeBookings);

  /* Letters, spaces, apostrophes, hyphens and periods only */
  function nameChars(label) {
    const pattern = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/;
    return (v) => (pattern.test(String(v || '').trim()) ? null : label + ' should use letters only.');
  }

  const LOGIN_RULES = {
    loginEmail: [R.required('Email address'), R.email()],
    loginPassword: [R.required('Password')]
  };

  const REGISTER_RULES = {
    regFirst: [R.required('First name'), R.minLen(2, 'First name'), R.maxLen(40, 'First name'), nameChars('First name')],
    regLast: [R.required('Last name'), R.minLen(2, 'Last name'), R.maxLen(40, 'Last name'), nameChars('Last name')],
    regEmail: [R.required('Email address'), R.email()],
    regPhone: [R.phonePH(true)],
    regPassword: [R.password()],
    regConfirm: [
      (v) => (v ? null : 'Please confirm your password.'),
      (v) => (v === $('#regPassword').value ? null : 'Passwords do not match.')
    ],
    regTerms: [(v) => (v ? null : 'Please accept the terms to continue.')]
  };

  const SERVER_FIELD_MAP = { firstName: 'regFirst', lastName: 'regLast', email: 'regEmail', phone: 'regPhone', password: 'regPassword' };

  function fieldMessage(id, rulesMap) {
    const input = document.getElementById(id);
    if (!input) return null;
    const value = input.type === 'checkbox' ? input.checked : input.value;
    const checks = rulesMap[id] || [];
    return checks.map((check) => check(value)).find(Boolean) || null;
  }

  /* Validates every field in a map. Shows inline errors and focuses the first. */
  function validateAll(form, rulesMap) {
    clearFieldErrors(form);
    const problems = [];
    Object.keys(rulesMap).forEach((id) => {
      const message = fieldMessage(id, rulesMap);
      if (message) {
        setFieldError(document.getElementById(id), message);
        problems.push(message);
      }
    });
    const first = Object.keys(rulesMap).find((id) => document.getElementById(id).getAttribute('aria-invalid') === 'true');
    if (first) document.getElementById(first).focus();
    return problems;
  }

  /* Live checks: validate on blur, and clear the error as soon as it is fixed. */
  function liveValidate(rulesMap) {
    Object.keys(rulesMap).forEach((id) => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('blur', () => setFieldError(input, fieldMessage(id, rulesMap)));
      input.addEventListener('input', () => {
        if (input.getAttribute('aria-invalid') === 'true') setFieldError(input, fieldMessage(id, rulesMap));
      });
    });
  }

  /* ---------- Tabs ---------- */
  const tabs = {
    login: { tab: $('#tabLogin'), panel: $('#panelLogin') },
    register: { tab: $('#tabRegister'), panel: $('#panelRegister') }
  };

  function showTab(name, focus) {
    Object.entries(tabs).forEach(([key, t]) => {
      const active = key === name;
      t.tab.setAttribute('aria-selected', String(active));
      t.tab.tabIndex = active ? 0 : -1;
      t.panel.hidden = !active;
    });
    if (focus) tabs[name].tab.focus();
  }

  tabs.login.tab.addEventListener('click', () => showTab('login'));
  tabs.register.tab.addEventListener('click', () => showTab('register'));
  document.querySelectorAll('[data-switch]').forEach((btn) => {
    btn.addEventListener('click', () => showTab(btn.dataset.switch, true));
  });
  [tabs.login.tab, tabs.register.tab].forEach((tab) => {
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      const next = tab === tabs.login.tab ? 'register' : 'login';
      showTab(next, true);
    });
  });

  /* ---------- Login ---------- */
  const loginForm = $('#loginForm');
  const loginAlert = $('#loginAlert');
  const loginSubmit = $('#loginSubmit');

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormAlert(loginAlert, []);
    const problems = validateAll(loginForm, LOGIN_RULES);
    if (problems.length) return;

    setBusy(loginSubmit, true, 'Logging in…');
    try {
      const session = await SNE.api.login({
        email: $('#loginEmail').value.trim(),
        password: $('#loginPassword').value,
        role: 'customer'
      });
      syncAccountNav(session);
      SNE.go('');
    } catch (err) {
      showFormAlert(loginAlert, [errorMessage(err)]);
    } finally {
      setBusy(loginSubmit, false);
    }
  });

  /* ---------- Registration ---------- */
  const registerForm = $('#registerForm');
  const registerAlert = $('#registerAlert');
  const registerSubmit = $('#registerSubmit');

  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormAlert(registerAlert, []);
    const problems = validateAll(registerForm, REGISTER_RULES);
    if (problems.length) {
      showFormAlert(registerAlert, problems);
      return;
    }

    setBusy(registerSubmit, true, 'Creating account…');
    try {
      const session = await SNE.api.register({
        firstName: $('#regFirst').value.trim(),
        lastName: $('#regLast').value.trim(),
        email: $('#regEmail').value.trim(),
        phone: $('#regPhone').value.trim(),
        password: $('#regPassword').value
      });
      syncAccountNav(session);
      toast('Account created. Welcome to Seven Nations!', 'ok');
      SNE.go('');
    } catch (err) {
      const mapped = err && err.field && SERVER_FIELD_MAP[err.field];
      if (mapped) setFieldError(document.getElementById(mapped), err.message);
      showFormAlert(registerAlert, [errorMessage(err)]);
    } finally {
      setBusy(registerSubmit, false);
    }
  });

  liveValidate(LOGIN_RULES);
  liveValidate(REGISTER_RULES);
  $('#regPassword').addEventListener('input', () => {
    if ($('#regConfirm').value) setFieldError($('#regConfirm'), fieldMessage('regConfirm', REGISTER_RULES));
  });

  /* ---------- Init ---------- */
  async function init() {
    if (!SNE.config.usingRemote) $('#custDemoHint').hidden = false;

    try {
      const session = await SNE.api.session();
      syncAccountNav(session);
      if (session && session.role === 'customer') {
        SNE.go('');
      } else if (session && session.role === 'director') {
        SNE.go('dashboard');
      } else {
        renderHomeGuest();
      }
    } catch (err) {
      renderHomeGuest();
      showFormAlert(loginAlert, [errorMessage(err)]);
    }
  }

  SNE.onRoute('account', init);
})();

/* ---- traveler-profile.js ---- */
(function () {
  'use strict';
  if (!document.getElementById('view-profile')) return;

  const SNE = window.SNE;
  const UI = window.SNEUI;
  if (!SNE || !UI) return;

  const { $, setFieldError, clearFieldErrors, showFormAlert, setBusy, toast, errorMessage, rules: R } = UI;
  const nameRule = (value) => (/^[\p{L}][\p{L} .'-]*$/u.test(String(value || '').trim()) ? null : 'Enter a valid full name.');
  const profileRules = {
    profileName: [R.required('Full name'), R.minLen(2, 'Full name'), R.maxLen(100, 'Full name'), nameRule],
    profileEmail: [R.required('Email address'), R.email()],
    profilePhone: [R.phonePH(true)],
    profileCurrentPassword: [R.required('Current password')]
  };
  const passwordRules = {
    passwordCurrent: [R.required('Current password')],
    passwordNew: [R.password()],
    passwordConfirm: [
      R.required('Password confirmation'),
      (value) => (value === $('#passwordNew').value ? null : 'Passwords do not match.')
    ]
  };

  function validate(form, alert, map) {
    clearFieldErrors(form);
    showFormAlert(alert, []);
    const errors = [];
    Object.keys(map).forEach((id) => {
      const input = document.getElementById(id);
      const message = map[id].map((check) => check(input.type === 'checkbox' ? input.checked : input.value.trim())).find(Boolean);
      if (message) {
        setFieldError(input, message);
        errors.push(message);
      }
    });
    if (errors.length) {
      showFormAlert(alert, errors);
      const first = form.querySelector('[aria-invalid="true"]');
      if (first) first.focus();
    }
    return errors;
  }

  async function loadProfile() {
    const session = await SNE.api.session();
    if (!session || session.role !== 'customer') {
      SNE.go(session && ['director', 'admin'].includes(session.role) ? 'dashboard' : 'account');
      return;
    }
    SNE.syncAccountNav(session);
    try {
      const profile = await SNE.api.profile();
      $('#profileName').value = profile.name || '';
      $('#profileEmail').value = profile.email || '';
      $('#profilePhone').value = profile.phone || '';
      $('#profileCurrentPassword').value = '';
    } catch (err) {
      toast('Profile could not be loaded: ' + errorMessage(err), 'bad');
    }
  }

  $('#profileForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const alert = $('#profileAlert');
    if (validate(form, alert, profileRules).length) return;
    const button = $('#profileSave');
    setBusy(button, true, 'Saving…');
    try {
      const profile = await SNE.api.updateProfile({
        name: $('#profileName').value.trim(),
        email: $('#profileEmail').value.trim(),
        phone: $('#profilePhone').value.trim(),
        currentPassword: $('#profileCurrentPassword').value
      });
      $('#profileCurrentPassword').value = '';
      SNE.syncAccountNav({ role: 'customer', name: profile.name, email: profile.email });
      toast('Profile updated.', 'ok');
    } catch (err) {
      const fields = { name: 'profileName', email: 'profileEmail', phone: 'profilePhone', currentPassword: 'profileCurrentPassword' };
      if (err.field && fields[err.field]) setFieldError(document.getElementById(fields[err.field]), err.message);
      showFormAlert(alert, [errorMessage(err)]);
    } finally {
      setBusy(button, false);
    }
  });

  $('#passwordNew').addEventListener('input', () => {
    const confirm = $('#passwordConfirm');
    if (confirm.value && confirm.getAttribute('aria-invalid') === 'true') {
      setFieldError(confirm, passwordRules.passwordConfirm.map((check) => check(confirm.value)).find(Boolean));
    }
  });

  $('#passwordForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const alert = $('#passwordAlert');
    if (validate(form, alert, passwordRules).length) return;
    const button = $('#passwordSave');
    setBusy(button, true, 'Updating…');
    try {
      await SNE.api.changePassword({
        currentPassword: $('#passwordCurrent').value,
        newPassword: $('#passwordNew').value
      });
      form.reset();
      toast('Password updated. Use the new password next time you sign in.', 'ok');
    } catch (err) {
      const fields = { currentPassword: 'passwordCurrent', newPassword: 'passwordNew' };
      if (err.field && fields[err.field]) setFieldError(document.getElementById(fields[err.field]), err.message);
      showFormAlert(alert, [errorMessage(err)]);
    } finally {
      setBusy(button, false);
    }
  });

  SNE.onRoute('profile', loadProfile);
})();

/* ---- public-booking-lookup.js ---- */
(function () {
  'use strict';
  if (!document.getElementById('view-booking-lookup')) return;

  const SNE = window.SNE;
  const UI = window.SNEUI;
  if (!SNE || !UI) return;
  const { $, setFieldError, clearFieldErrors, showFormAlert, setBusy, errorMessage, fmtDate, fmtPeso, statusBadge, rules: R } = UI;
  const form = $('#bookingLookupForm');
  const alert = $('#bookingLookupAlert');
  const fields = {
    lookupReference: [R.required('Booking reference'), R.maxLen(30, 'Booking reference')],
    lookupEmail: [R.required('Email address'), R.email()]
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors(form);
    showFormAlert(alert, []);
    $('#bookingLookupResult').hidden = true;
    const errors = [];
    Object.keys(fields).forEach((id) => {
      const input = document.getElementById(id);
      const message = fields[id].map((check) => check(input.value.trim())).find(Boolean);
      if (message) {
        setFieldError(input, message);
        errors.push(message);
      }
    });
    if (errors.length) {
      showFormAlert(alert, errors);
      const first = form.querySelector('[aria-invalid="true"]');
      if (first) first.focus();
      return;
    }

    const button = $('#lookupSubmit');
    setBusy(button, true, 'Searching…');
    try {
      const booking = await SNE.api.lookupBooking({
        reference: $('#lookupReference').value.trim().toUpperCase(),
        email: $('#lookupEmail').value.trim()
      });
      $('#lookupPackage').textContent = booking.packageName;
      $('#lookupTrip').textContent = booking.nation + ' · ' + fmtDate(booking.departureDate);
      $('#lookupInvoice').textContent = booking.invoice;
      $('#lookupBadges').replaceChildren(statusBadge(booking.status), statusBadge(booking.paymentStatus));
      $('#lookupTotal').textContent = fmtPeso(booking.total);
      $('#lookupPaid').textContent = fmtPeso(booking.amountPaid);
      $('#lookupBalance').textContent = fmtPeso(booking.balance);
      $('#lookupDeadline').textContent = fmtDate(booking.deadlines.balanceDue);
      $('#bookingLookupResult').hidden = false;
      $('#bookingLookupResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (err) {
      showFormAlert(alert, [errorMessage(err)]);
    } finally {
      setBusy(button, false);
    }
  });
})();

/* ---- my-bookings.js ---- */
/* ==========================================================================
   My Bookings (my-bookings.js)
   Booking list, invoice reference, balance and lock countdowns, and passenger
   record view/edit. Edits are checked again by the data layer, which is the
   source of truth for lock rules.
   ========================================================================== */
(function () {
  'use strict';

  /* Only bind when this portal view exists on the page */
  if (!document.getElementById('view-my-bookings')) return;

  const SNE = window.SNE;
  const UI = window.SNEUI;
  if (!SNE || !UI) return;

  const { $, el, fmtDate, fmtPeso, statusBadge, toast, errorMessage, createDialog, setBusy, showFormAlert, setFieldError, clearFieldErrors, rules: R } = UI;

  const state = { bookings: [], selectedRef: null, detail: null, dialog: null };

  /* ---------- Session guard ---------- */
  function goToLogin() {
    SNE.go('account');
  }

  /* ---------- Booking list ---------- */
  function renderList() {
    const list = $('#bookingList');
    list.replaceChildren();
    $('#emptyState').hidden = state.bookings.length > 0;

    state.bookings.forEach((b) => {
      const selected = b.ref === state.selectedRef;
      const button = el('button', {
        type: 'button',
        class: 'sne-booking-card' + (selected ? ' is-selected' : ''),
        'aria-pressed': String(selected),
        dataset: { ref: b.ref }
      }, [
        el('span', { class: 'sne-booking-card-top' }, [
          el('strong', { text: b.packageName }),
          el('span', { class: 'sne-muted sm', text: b.ref })
        ]),
        el('span', { class: 'sne-muted sm', text: fmtDate(b.departureDate) + ' · ' + b.adults + ' adult' + (b.adults === 1 ? '' : 's') }),
        el('span', { class: 'sne-badges' }, [statusBadge(b.status), statusBadge(b.paymentStatus)])
      ]);
      button.addEventListener('click', () => selectBooking(b.ref));
      list.append(el('li', {}, [button]));
    });
  }

  /* ---------- Detail panel ---------- */
  function setText(id, text) {
    $('#' + id).textContent = text;
  }

  /* Deadlines are stored as UTC instants at Manila midnight; show the Manila calendar date. */
  function manilaIso(instant) {
    return new Date(instant).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  }

  function travelersText(b) {
    const parts = [];
    if (b.adults) parts.push(b.adults + ' adult' + (b.adults === 1 ? '' : 's'));
    if (b.children) parts.push(b.children + ' child' + (b.children === 1 ? '' : 'ren'));
    if (b.infants) parts.push(b.infants + ' infant' + (b.infants === 1 ? '' : 's'));
    return parts.join(', ');
  }

  function renderDetail(b) {
    state.detail = b;
    $('#detailPlaceholder').hidden = true;
    $('#detailBody').hidden = false;

    setText('detailTitle', b.packageName);
    setText('detailSub', b.nation + ' · Booking ' + b.ref);
    const badges = $('#detailBadges');
    badges.replaceChildren(statusBadge(b.status), statusBadge(b.paymentStatus));

    setText('invoiceRef', b.invoice);
    setText('factDeparture', fmtDate(b.departureDate) + ' (' + b.season + ')');
    setText('factDuration', b.duration);
    setText('factTravelers', travelersText(b));
    setText('factAddons', b.addons.length ? b.addons.map((a) => a.label).join(', ') : 'None');
    setText('factTotal', fmtPeso(b.total));
    setText('factPaid', fmtPeso(b.amountPaid));
    setText('factBalance', fmtPeso(b.balance));

    renderDeadlines(b);
    renderPassengers(b);
    const passengers = Array.isArray(b.passengers) ? b.passengers : [];
    const verificationSupported = passengers.every((passenger) => passenger.verificationSupported !== false);
    const verified = passengers.filter((passenger) => passenger.verificationStatus === 'verified').length;
    $('#exportManifestBtn').disabled = passengers.length === 0;
    $('#manifestStatus').textContent = !verificationSupported
      ? 'Manifest in progress — verification is not tracked by the current database schema.'
      : (passengers.length && verified === passengers.length
        ? 'Final manifest ready — all ' + passengers.length + ' passenger records are verified.'
        : 'Manifest in progress — ' + verified + ' of ' + passengers.length + ' passenger records verified.');
    UI.startCountdowns();
  }

  function renderDeadlines(b) {
    const cancelled = b.status === 'cancelled';
    const settled = b.balance <= 0 && !cancelled;
    const balanceTimer = $('#balanceTimer');
    const lockTimer = $('#lockTimer');
    const balanceBox = $('#balanceBox');
    const lockBox = $('#lockBox');

    balanceBox.classList.toggle('is-muted', cancelled || settled);
    if (cancelled) {
      setText('balanceNote', 'This booking was cancelled. No balance is due.');
      balanceTimer.removeAttribute('data-countdown-target');
      balanceTimer.textContent = '—';
    } else if (settled) {
      setText('balanceNote', 'Paid in full. Thank you!');
      balanceTimer.removeAttribute('data-countdown-target');
      balanceTimer.textContent = 'Settled';
    } else {
      balanceTimer.dataset.countdownTarget = b.deadlines.balanceDue;
      balanceTimer.dataset.countdownDone = 'Deadline passed';
      setText('balanceNote', 'Settle the balance by ' + fmtDate(manilaIso(b.deadlines.balanceDue)) + ' (30 days before departure). Contact the office if you need more time.');
    }

    const locked = cancelled || Date.now() >= Date.parse(b.deadlines.passengerLockAt);
    lockBox.classList.toggle('is-muted', locked);
    if (cancelled) {
      lockTimer.removeAttribute('data-countdown-target');
      lockTimer.textContent = '—';
      setText('lockNote', 'Passenger edits are unavailable for cancelled bookings.');
    } else if (locked) {
      lockTimer.removeAttribute('data-countdown-target');
      lockTimer.textContent = 'Locked';
      setText('lockNote', 'Passenger details are locked for final manifest. Contact the office for changes.');
    } else {
      lockTimer.dataset.countdownTarget = b.deadlines.passengerLockAt;
      lockTimer.dataset.countdownDone = 'Locked';
      setText('lockNote', 'Update names, IDs, and emergency contacts before this time.');
    }
  }

  function passengerEditable(b) {
    return b.status !== 'cancelled' && Date.now() < Date.parse(b.deadlines.passengerLockAt);
  }

  function nameParts(p) {
    const fallback = SNE.helpers.splitName(p.name);
    return { firstName: p.firstName || fallback.firstName, lastName: p.lastName || fallback.lastName };
  }

  function nameCheck(label) {
    const pattern = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/;
    return (v) => (pattern.test(String(v || '').trim()) ? null : label + ' should use letters only.');
  }

  function typeLabel(type) {
    return type.charAt(0).toUpperCase() + type.slice(1);
  }

  function renderPassengers(b) {
    const rows = $('#paxRows');
    rows.replaceChildren();
    const editable = passengerEditable(b);

    b.passengers.forEach((p) => {
      const verification = p.verificationSupported === false
        ? [el('span', { class: 'sne-muted sm', text: 'Not tracked by current schema' })]
        : [statusBadge(p.verificationStatus || 'pending')];
      if (p.verificationNote) verification.push(el('span', { class: 'sne-muted sm', text: p.verificationNote }));
      const editBtn = el('button', {
        type: 'button',
        class: 'btn alt sm',
        text: editable ? 'Edit' : 'View',
        'aria-label': (editable ? 'Edit' : 'View') + ' passenger ' + (p.name || typeLabel(p.type))
      });
      editBtn.addEventListener('click', () => openPassengerDialog(p));

      rows.append(el('tr', {}, [
        el('td', { text: p.name || 'Name needed' }),
        el('td', { text: typeLabel(p.type) }),
        el('td', { text: p.dobSupported === false ? 'Not stored' : (p.dob ? fmtDate(p.dob) : '—') }),
        el('td', { text: p.idNumber || '—' }),
        el('td', { text: p.diet || '—' }),
        el('td', { text: p.emergencyName ? p.emergencyName + (p.emergencyPhone ? ' · ' + p.emergencyPhone : '') : '—' }),
        el('td', {}, verification),
        el('td', {}, [editBtn])
      ]));
    });

    $('#paxNote').textContent = editable
      ? 'Keep these details accurate. They appear on your manifest and must match your ID at boarding.'
      : 'Passenger details are view-only now. Contact the office if something needs correcting.';
  }

  /* ---------- Passenger edit dialog ---------- */
  function buildPassengerForm(p) {
    const today = SNE.helpers.todayIso();
    const identityFields = [];
    if (p.dobSupported !== false) {
      identityFields.push(el('div', {}, [
        el('label', { for: 'paxDob', text: 'Date of birth' }),
        el('input', { id: 'paxDob', type: 'date', max: today, value: p.dob || '' })
      ]));
    }
    identityFields.push(el('div', {}, [
      el('label', { for: 'paxId', text: 'ID or passport number' }),
      el('input', { id: 'paxId', autocomplete: 'off', value: p.idNumber || '' })
    ]));
    return el('form', { id: 'paxForm', class: 'sne-form', novalidate: true }, [
      el('div', { class: 'form-alert', id: 'paxAlert', tabindex: '-1', role: 'alert', hidden: true }),
      el('div', { class: 'sne-two-col' }, [
        el('div', {}, [
          el('label', { for: 'paxFirst', text: 'First name (as on ID)' }),
          el('input', { id: 'paxFirst', autocomplete: 'off', value: nameParts(p).firstName })
        ]),
        el('div', {}, [
          el('label', { for: 'paxLast', text: 'Last name' }),
          el('input', { id: 'paxLast', autocomplete: 'off', value: nameParts(p).lastName })
        ])
      ]),
      el('div', { class: 'sne-two-col' }, identityFields),
      el('div', { class: 'sne-two-col' }, [
        el('div', {}, [
          el('label', { for: 'paxEcName', text: 'Emergency contact name' }),
          el('input', { id: 'paxEcName', autocomplete: 'off', value: p.emergencyName || '' })
        ]),
        el('div', {}, [
          el('label', { for: 'paxEcPhone', text: 'Emergency contact number' }),
          el('input', { id: 'paxEcPhone', type: 'tel', inputmode: 'tel', value: p.emergencyPhone || '' })
        ])
      ]),
      el('div', {}, [
        el('label', { for: 'paxDiet', text: 'Dietary needs or medical notes (optional)' }),
        el('textarea', { id: 'paxDiet', rows: '2', maxlength: '200' }, [])
      ])
    ]);
  }

  function openPassengerDialog(p) {
    const b = state.detail;
    const editable = passengerEditable(b);
    if (!state.dialog) state.dialog = createDialog('Passenger record');
    const dlg = state.dialog;

    dlg.setTitle(editable ? 'Edit passenger record' : 'Passenger record');
    const form = buildPassengerForm(p);
    dlg.setBody([
      el('p', { class: 'sne-muted sm', text: typeLabel(p.type) + ' traveler on booking ' + b.ref + '.' }),
      form
    ]);
    $('#paxDiet', form).value = p.diet || '';
    if (!editable) {
      form.querySelectorAll('input, textarea').forEach((input) => { input.disabled = true; });
    }

    const actions = [{ label: editable ? 'Cancel' : 'Close', class: 'btn alt', onClick: () => dlg.close() }];
    if (editable) actions.push({ label: 'Save changes', class: 'btn', onClick: () => submitPassenger(p, form, dlg) });
    dlg.setActions(actions);
    dlg.open();
  }

  function validatePassenger(form) {
    clearFieldErrors(form);
    const checks = {
      paxFirst: [R.required('First name'), R.minLen(2, 'First name'), R.maxLen(40, 'First name'), nameCheck('First name')],
      paxLast: [R.required('Last name'), R.minLen(2, 'Last name'), R.maxLen(40, 'Last name'), nameCheck('Last name')],
      paxDob: [(v) => (!v || v <= SNE.helpers.todayIso() ? null : 'Date of birth cannot be in the future.')],
      paxId: [(v) => (!v || /^[A-Za-z0-9-]{4,30}$/.test(v) ? null : 'Use 4 to 30 letters or digits.')],
      paxEcPhone: [(v) => (!v || /^\+?[0-9 ()-]{7,20}$/.test(v) ? null : 'Enter a valid contact number.')]
    };
    const problems = [];
    Object.keys(checks).forEach((id) => {
      const input = document.getElementById(id);
      if (!input || input.disabled) return;
      const message = checks[id].map((c) => c(input.value.trim())).find(Boolean);
      if (message) {
        setFieldError(input, message);
        problems.push(message);
      }
    });
    if (problems.length) {
      const first = form.querySelector('[aria-invalid="true"]');
      if (first) first.focus();
    }
    return problems;
  }

  async function submitPassenger(p, form, dlg) {
    const alert = $('#paxAlert', form);
    showFormAlert(alert, []);
    const problems = validatePassenger(form);
    if (problems.length) {
      showFormAlert(alert, problems);
      return;
    }

    const saveBtn = Array.from(dlg.footer.querySelectorAll('button')).find((b) => b.textContent === 'Save changes');
    setBusy(saveBtn, true, 'Saving…');
    try {
      const changes = {
        firstName: $('#paxFirst').value.trim(),
        lastName: $('#paxLast').value.trim(),
        idNumber: $('#paxId').value.trim(),
        emergencyName: $('#paxEcName').value.trim(),
        emergencyPhone: $('#paxEcPhone').value.trim(),
        diet: $('#paxDiet').value.trim()
      };
      if (p.dobSupported !== false) changes.dob = $('#paxDob').value;
      await SNE.api.updatePassenger(p.id, changes);
      toast('Passenger record saved.', 'ok');
      dlg.close();
      await openBooking(state.selectedRef);
    } catch (err) {
      const fieldMap = { firstName: 'paxFirst', lastName: 'paxLast', idNumber: 'paxId', emergencyName: 'paxEcName', emergencyPhone: 'paxEcPhone' };
      if (p.dobSupported !== false) fieldMap.dob = 'paxDob';
      if (err.field && fieldMap[err.field]) setFieldError(document.getElementById(fieldMap[err.field]), err.message);
      showFormAlert(alert, [errorMessage(err)]);
      setBusy(saveBtn, false);
    }
  }

  /* ---------- Selection & loading ---------- */
  async function openBooking(ref) {
    try {
      const detail = await SNE.api.booking(ref);
      state.selectedRef = ref;
      renderDetail(detail);
      renderList();
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  function selectBooking(ref) {
    openBooking(ref);
  }

  async function init() {
    const session = await SNE.api.session().catch(() => null);
    if (!session || session.role !== 'customer') return goToLogin();
    SNE.syncAccountNav(session);

    $('#welcome').textContent = 'Welcome back, ' + session.name.split(/\s+/)[0] + '. Track your reservations and passenger details here.';

    try {
      state.bookings = await SNE.api.bookings();
      SNE.homeBookings.render(session, state.bookings);
    } catch (err) {
      toast(errorMessage(err), 'bad');
      state.bookings = [];
    }
    renderList();

    const initial = state.bookings.find((b) => b.ref === state.selectedRef) || state.bookings[0];
    if (initial) openBooking(initial.ref);
  }

  $('#exportManifestBtn').addEventListener('click', () => {
    if (state.detail) UI.downloadManifest(state.detail);
  });

  SNE.onRoute('my-bookings', init);
})();

/* ---- director-login.js ---- */
/* ==========================================================================
   Director sign-in (director-login.js)
   Separate from customer login: uses role "director" and redirects to the
   dashboard. Customer credentials are rejected by the data layer.
   ========================================================================== */
(function () {
  'use strict';

  /* Only bind when this portal view exists on the page */
  if (!document.getElementById('view-director-login')) return;

  const SNE = window.SNE;
  const UI = window.SNEUI;
  if (!SNE || !UI) return;

  const { $, setFieldError, clearFieldErrors, showFormAlert, setBusy, errorMessage, rules: R } = UI;

  const RULES = {
    dirEmail: [R.required('Staff email'), R.email()],
    dirPassword: [R.required('Password')]
  };

  const form = $('#directorForm');
  const alertBox = $('#directorAlert');
  const submit = $('#directorSubmit');

  function fieldMessage(id) {
    const input = document.getElementById(id);
    return RULES[id].map((check) => check(input.value)).find(Boolean) || null;
  }

  function validate() {
    clearFieldErrors(form);
    const problems = [];
    Object.keys(RULES).forEach((id) => {
      const message = fieldMessage(id);
      if (message) {
        setFieldError(document.getElementById(id), message);
        problems.push(message);
      }
    });
    const first = form.querySelector('[aria-invalid="true"]');
    if (first) first.focus();
    return problems;
  }

  Object.keys(RULES).forEach((id) => {
    const input = document.getElementById(id);
    input.addEventListener('blur', () => setFieldError(input, fieldMessage(id)));
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormAlert(alertBox, []);
    const problems = validate();
    if (problems.length) {
      showFormAlert(alertBox, problems);
      return;
    }

    setBusy(submit, true, 'Signing in…');
    try {
      const session = await SNE.api.login({
        email: $('#dirEmail').value.trim(),
        password: $('#dirPassword').value,
        role: 'director'
      });
      SNE.syncAccountNav(session);
      SNE.go('dashboard');
    } catch (err) {
      showFormAlert(alertBox, [errorMessage(err)]);
    } finally {
      setBusy(submit, false);
    }
  });

  function init() {
    if (!SNE.config.usingRemote) $('#dirDemoHint').hidden = false;
    SNE.api.session().then((session) => {
      if (session && ['director', 'admin'].includes(session.role)) SNE.go('dashboard');
    }).catch(() => {});
  }

  SNE.onRoute('director-login', init);
})();

/* ---- dashboard.js ---- */
/* ==========================================================================
   Director dashboard (dashboard.js)
   KPI cards, booking queue (search, filters, status and payment controls),
   tour package CRUD, slot inventory CRUD, and passenger record management.
   Every mutation goes through SNE.api and then refreshes the view.
   ========================================================================== */
(function () {
  'use strict';

  /* Only bind when this portal view exists on the page */
  if (!document.getElementById('view-dashboard')) return;

  const SNE = window.SNE;
  const UI = window.SNEUI;
  if (!SNE || !UI) return;

  const { $, $$, el, fmtDate, fmtDateTime, fmtPeso, statusBadge, toast, errorMessage, setBusy,
          setFieldError, clearFieldErrors, showFormAlert, createDialog, confirmDialog, rules: R } = UI;

  const STATUS_OPTIONS = ['pending', 'confirmed', 'cancelled'];
  const PAYMENT_OPTIONS = SNE.config.apiBase
    ? ['unpaid', 'deposit', 'paid']
    : ['unpaid', 'deposit', 'paid', 'refunded'];
  const DURATION_OPTIONS = ['2D1N', '3D2N', '3D3N', '4D3N', '5D4N', '6D5N'];
  const PASSENGER_TYPES = { adult: 'Adult', child: 'Child', infant: 'Infant' };

  const state = {
    packages: [],
    inventory: [],
    bookings: [],
    passengers: [],
    inquiries: [],
    stats: null,
    bookingFilters: { q: '', status: '', nation: '' },
    passengerQuery: '',
    inquiryQuery: ''
  };

  const dialog = createDialog('');
  let searchTimer = null;

  /* ---------- Data loading ---------- */
  async function refreshAll() {
    try {
      const [stats, packages, inventory, bookings, passengers, inquiries] = await Promise.all([
        SNE.api.stats(),
        SNE.api.packages(),
        SNE.api.inventory(),
        SNE.api.bookings(state.bookingFilters),
        SNE.api.passengers({ q: state.passengerQuery }),
        SNE.api.inquiries()
      ]);
      state.stats = stats;
      state.packages = packages;
      state.inventory = inventory;
      state.bookings = bookings;
      state.passengers = passengers;
      state.inquiries = inquiries;
      renderAll();
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  async function refreshBookings() {
    try {
      state.bookings = await SNE.api.bookings(state.bookingFilters);
      renderBookings();
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  async function refreshPassengers() {
    try {
      state.passengers = await SNE.api.passengers({ q: state.passengerQuery });
      renderPassengers();
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  /* ---------- Rendering: KPIs ---------- */
  function renderKpis() {
    const s = state.stats;
    if (!s) return;
    $('#kpiTotal').textContent = s.totalBookings.toLocaleString('en-PH');
    $('#kpiPendingConfirmed').textContent = s.pending + ' / ' + s.confirmed;
    $('#kpiCancelled').textContent = 'Cancelled: ' + s.cancelled;
    $('#kpiPackages').textContent = s.activePackages + ' of ' + s.totalPackages;
    $('#kpiRevenue').textContent = fmtPeso(s.totalRevenue);
  }

  /* ---------- Rendering: booking queue ---------- */
  function selectControl(options, value, label, onChange) {
    const select = el('select', { class: 'sne-select', 'aria-label': label },
      options.map((o) => el('option', { value: o, text: UI.STATUS_LABELS[o] || o })));
    select.value = value;
    select.addEventListener('change', () => onChange(select, value));
    return select;
  }

  async function updateBooking(ref, patch, control, previous) {
    control.disabled = true;
    try {
      await SNE.api.updateBooking(ref, patch);
      toast('Booking ' + ref + ' updated.', 'ok');
      await refreshAll();
    } catch (err) {
      control.value = previous;
      control.disabled = false;
      toast(errorMessage(err), 'bad');
    }
  }

  function renderBookings() {
    const tbody = $('#bqRows');
    tbody.replaceChildren();
    $('#bqCount').textContent = 'Showing ' + state.bookings.length + ' booking' + (state.bookings.length === 1 ? '' : 's') + '.';

    if (!state.bookings.length) {
      tbody.append(el('tr', {}, [el('td', { colspan: '8', class: 'sne-empty-cell', text: 'No bookings match these filters.' })]));
      return;
    }

    state.bookings.forEach((b) => {
      const statusSel = selectControl(STATUS_OPTIONS, b.status, 'Booking status for ' + b.ref,
        (control, previous) => updateBooking(b.ref, { status: control.value }, control, previous));
      const paySel = selectControl(PAYMENT_OPTIONS, b.paymentStatus, 'Payment status for ' + b.ref,
        (control, previous) => updateBooking(b.ref, { paymentStatus: control.value }, control, previous));
      const manifestBtn = el('button', { type: 'button', class: 'btn alt sm', text: 'View / export' });
      manifestBtn.addEventListener('click', () => openManifest(b));

      tbody.append(el('tr', {}, [
        el('td', {}, [
          el('strong', { text: b.ref }),
          el('br'),
          el('span', { class: 'sne-muted sm', text: b.invoice })
        ]),
        el('td', {}, [el('div', { text: b.customerName }), el('span', { class: 'sne-muted sm', text: b.customerEmail })]),
        el('td', {}, [el('div', { text: b.packageName }), el('span', { class: 'sne-muted sm', text: fmtDate(b.departureDate) + ' · ' + b.season })]),
        el('td', { text: String(b.adults + b.children + b.infants) }),
        el('td', {}, [el('div', { text: fmtPeso(b.total) }), el('span', { class: 'sne-muted sm', text: 'Paid ' + fmtPeso(b.amountPaid) })]),
        el('td', {}, [statusSel]),
        el('td', {}, [paySel]),
        el('td', {}, [manifestBtn])
      ]));
    });
  }

  async function openManifest(bookingSummary) {
    try {
      const booking = await SNE.api.booking(bookingSummary.ref);
      const passengers = Array.isArray(booking.passengers) ? booking.passengers : [];
      const verificationSupported = passengers.every((passenger) => passenger.verificationSupported !== false);
      const verified = passengers.filter((passenger) => passenger.verificationStatus === 'verified').length;
      const summary = el('p', {
        class: 'notice sm',
        text: !verificationSupported
          ? 'Draft manifest: passenger verification is not tracked by the current database schema.'
          : (passengers.length && verified === passengers.length
            ? 'Final manifest: all ' + passengers.length + ' records are verified.'
            : 'Draft manifest: ' + verified + ' of ' + passengers.length + ' records verified. Review all records before departure.')
      });
      const headings = ['Traveler', 'Type', 'Date of birth', 'ID / passport', 'Dietary needs', 'Emergency contact', 'Verification'];
      const head = el('thead', {}, [el('tr', {}, headings.map((label) => el('th', { scope: 'col', text: label })))]);
      const body = el('tbody', {}, passengers.map((passenger) => {
        const contact = [passenger.emergencyName, passenger.emergencyPhone].filter(Boolean).join(' · ');
        return el('tr', {}, [
          el('td', { text: passenger.name || [passenger.firstName, passenger.lastName].filter(Boolean).join(' ') || 'Name needed' }),
          el('td', { text: PASSENGER_TYPES[passenger.type] || passenger.type }),
          el('td', { text: passenger.dobSupported === false ? 'Not stored' : (passenger.dob ? fmtDate(passenger.dob) : '—') }),
          el('td', { text: passenger.idNumber || '—' }),
          el('td', { text: passenger.diet || '—' }),
          el('td', { text: contact || '—' }),
          el('td', {}, [passenger.verificationSupported === false
            ? el('span', { class: 'sne-muted sm', text: 'Not tracked' })
            : statusBadge(passenger.verificationStatus || 'pending')])
        ]);
      }));
      const table = el('table', { class: 'sne-table' }, [head, body]);
      dialog.setTitle('Passenger manifest · ' + booking.ref);
      dialog.setBody([
        el('p', { class: 'sne-muted sm', text: booking.packageName + ' · ' + booking.nation + ' · ' + fmtDate(booking.departureDate) }),
        summary,
        el('div', { class: 'sne-table-wrap' }, [table])
      ]);
      dialog.setActions([
        { label: 'Close', class: 'btn alt', onClick: () => dialog.close() },
        { label: 'Download manifest CSV', class: 'btn', disabled: passengers.length === 0, onClick: () => UI.downloadManifest(booking) }
      ]);
      dialog.open();
    } catch (err) {
      toast('Manifest could not be loaded: ' + errorMessage(err), 'bad');
    }
  }

  function populateNationFilter() {
    const select = $('#bqNation');
    const current = state.bookingFilters.nation;
    const nations = Array.from(new Set(state.packages.map((p) => p.nation))).sort();
    select.replaceChildren(
      el('option', { value: '', text: 'All nations' }),
      ...nations.map((n) => el('option', { value: n, text: n }))
    );
    select.value = nations.includes(current) ? current : '';
  }

  /* ---------- Rendering: packages ---------- */
  function openSlotsFor(pkg) {
    return state.inventory.filter((s) => s.packageCode === pkg.code && !s.isPast && s.packageActive && s.active);
  }

  function renderPackages() {
    const tbody = $('#pkgRows');
    tbody.replaceChildren();
    if (!state.packages.length) {
      tbody.append(el('tr', {}, [el('td', { colspan: '8', class: 'sne-empty-cell', text: 'No packages yet. Add one to start selling.' })]));
      return;
    }
    state.packages.forEach((p) => {
      const open = state.inventory.filter((s) => s.packageCode === p.code && !s.isPast && s.packageActive && s.active)
        .reduce((n, s) => n + s.remaining, 0);
      const editBtn = el('button', { type: 'button', class: 'btn alt sm', text: 'Edit', 'aria-label': 'Edit package ' + p.code });
      const delBtn = el('button', { type: 'button', class: 'btn sm sne-danger', text: 'Delete', 'aria-label': 'Delete package ' + p.code });
      editBtn.addEventListener('click', () => openPackageForm(p));
      delBtn.addEventListener('click', () => deletePackage(p));
      tbody.append(el('tr', {}, [
        el('td', { text: p.code }),
        el('td', {}, [el('div', { text: p.nation }), el('span', { class: 'sne-muted sm', text: p.name })]),
        el('td', { text: p.dur }),
        el('td', { text: fmtPeso(p.base) }),
        el('td', { text: fmtPeso(p.peak) }),
        el('td', { text: String(open) }),
        el('td', {}, [el('span', { class: 'sne-badge is-' + (p.active ? 'ok' : 'muted'), text: p.active ? 'Open for booking' : 'Closed' })]),
        el('td', { class: 'sne-actions' }, [
          el('div', { class: 'sne-action-group' }, [editBtn, delBtn])
        ])
      ]));
    });
  }

  /* ---------- Rendering: inventory ---------- */
  function slotStatus(s) {
    if (!s.active) return { label: 'Inactive', tone: 'muted' };
    if (s.isPast) return { label: 'Closed (past)', tone: 'muted' };
    if (!s.packageActive) return { label: 'Package inactive', tone: 'muted' };
    if (s.remaining === 0) return { label: 'Sold out', tone: 'bad' };
    if (s.remaining <= 3) return { label: 'Low seats', tone: 'warn' };
    return { label: 'Open', tone: 'ok' };
  }

  function renderInventory() {
    const tbody = $('#invRows');
    tbody.replaceChildren();
    const filter = $('#invPackage').value;
    const rows = state.inventory.filter((s) => !filter || s.packageCode === filter);
    $('#invCount').textContent = 'Showing ' + rows.length + ' departure' + (rows.length === 1 ? '' : 's') + '.';

    if (!rows.length) {
      tbody.append(el('tr', {}, [el('td', { colspan: '8', class: 'sne-empty-cell', text: 'No departures for this package yet.' })]));
      return;
    }

    rows.forEach((s) => {
      const status = slotStatus(s);
      const badge = el('span', { class: 'sne-badge is-' + status.tone, text: status.label });
      const editBtn = el('button', { type: 'button', class: 'btn alt sm', text: 'Edit', 'aria-label': 'Edit departure ' + s.date + ' for ' + s.packageName });
      const delBtn = el('button', {
        type: 'button',
        class: 'btn sm sne-danger',
        text: 'Delete',
        disabled: s.booked > 0,
        title: s.booked > 0 ? 'Departures with active bookings cannot be deleted.' : '',
        'aria-label': 'Delete departure ' + s.date + ' for ' + s.packageName
      });
      editBtn.addEventListener('click', () => openSlotForm(s));
      delBtn.addEventListener('click', () => deleteSlot(s));
      tbody.append(el('tr', {}, [
        el('td', {}, [el('div', { text: s.packageName }), el('span', { class: 'sne-muted sm', text: s.packageCode })]),
        el('td', { text: fmtDate(s.date) }),
        el('td', { text: s.season }),
        el('td', { text: String(s.capacity) }),
        el('td', { text: String(s.booked) }),
        el('td', { text: String(s.remaining) }),
        el('td', {}, [badge]),
        el('td', { class: 'sne-actions' }, [
          el('div', { class: 'sne-action-group' }, [editBtn, delBtn])
        ])
      ]));
    });
  }

  function populatePackageFilter() {
    const select = $('#invPackage');
    const current = select.value;
    select.replaceChildren(
      el('option', { value: '', text: 'All packages' }),
      ...state.packages.map((p) => el('option', { value: p.code, text: p.code + ' · ' + p.nation }))
    );
    select.value = state.packages.some((p) => p.code === current) ? current : '';
  }

  /* ---------- Rendering: passengers ---------- */
  function renderPassengers() {
    const tbody = $('#prRows');
    tbody.replaceChildren();
    $('#prCount').textContent = 'Showing ' + state.passengers.length + ' record' + (state.passengers.length === 1 ? '' : 's') + '.';

    if (!state.passengers.length) {
      tbody.append(el('tr', {}, [el('td', { colspan: '9', class: 'sne-empty-cell', text: 'No passenger records match this search.' })]));
      return;
    }

    state.passengers.forEach((p) => {
      const editBtn = el('button', { type: 'button', class: 'btn alt sm', text: 'Edit', 'aria-label': 'Edit passenger ' + (p.name || p.id) });
      const reviewBtn = el('button', { type: 'button', class: 'btn alt sm', text: 'Review', 'aria-label': 'Review verification for ' + (p.name || p.id) });
      const delBtn = el('button', { type: 'button', class: 'btn sm sne-danger', text: 'Delete', 'aria-label': 'Delete passenger record ' + (p.name || p.id) });
      editBtn.addEventListener('click', () => openPassengerForm(p));
      if (p.verificationSupported !== false) reviewBtn.addEventListener('click', () => reviewPassenger(p));
      delBtn.addEventListener('click', () => deletePassenger(p));
      const verification = p.verificationSupported === false
        ? [el('span', { class: 'sne-muted sm', text: 'Not tracked by current schema' })]
        : [statusBadge(p.verificationStatus || 'pending')];
      if (p.reviewedBy) verification.push(el('span', { class: 'sne-muted sm', text: 'Reviewed by ' + p.reviewedBy }));
      if (p.reviewedAt) verification.push(el('span', { class: 'sne-muted sm', text: fmtDate(p.reviewedAt) }));
      if (p.verificationNote) verification.push(el('span', { class: 'sne-muted sm', text: p.verificationNote }));
      tbody.append(el('tr', {}, [
        el('td', { text: p.name || 'Name needed' }),
        el('td', { text: PASSENGER_TYPES[p.type] || p.type }),
        el('td', {}, [el('div', { text: p.bookingRef }), el('span', { class: 'sne-muted sm', text: p.customerName })]),
        el('td', { text: fmtDate(p.departureDate) }),
        el('td', { text: p.dobSupported === false ? 'Not stored' : (p.dob ? fmtDate(p.dob) : '—') }),
        el('td', { text: p.idNumber || '—' }),
        el('td', { text: p.emergencyName ? p.emergencyName + (p.emergencyPhone ? ' · ' + p.emergencyPhone : '') : '—' }),
        el('td', {}, verification),
        el('td', { class: 'sne-actions' }, [
          el('div', { class: 'sne-action-group' }, [
            ...(p.verificationSupported === false ? [] : [reviewBtn]), editBtn, delBtn
          ])
        ])
      ]));
    });
  }

  function reviewPassenger(passenger) {
    const fields = [
      {
        name: 'status',
        label: 'Verification status',
        type: 'select',
        options: [
          ['pending', 'Pending review'],
          ['verified', 'Verified'],
          ['needs_review', 'Needs correction']
        ],
        default: 'pending',
        rules: []
      },
      {
        name: 'note',
        label: 'Review note',
        type: 'textarea',
        max: 500,
        hint: 'Required when you mark a record as needing correction.',
        rules: [
          (value) => ($('#f-status').value === 'needs_review' && !String(value).trim()
            ? 'Explain what needs correction.'
            : null),
          (value) => (String(value).length <= 500 ? null : 'Keep the review note under 500 characters.')
        ]
      }
    ];
    openCrud({
      title: 'Review passenger · ' + (passenger.name || passenger.bookingRef),
      fields,
      values: { status: passenger.verificationStatus || 'pending', note: passenger.verificationNote || '' },
      submitLabel: 'Save review',
      onSubmit: async (data) => {
        await SNE.api.verifyPassenger(passenger.id, data);
        toast('Passenger verification updated.', 'ok');
        await refreshAll();
      }
    });
  }

  function renderInquiries() {
    const tbody = $('#inqRows');
    const query = state.inquiryQuery.toLowerCase();
    const inquiries = state.inquiries.filter((inquiry) =>
      [inquiry.contactName, inquiry.email, inquiry.nation, inquiry.message, inquiry.status]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
    tbody.replaceChildren();
    $('#inqCount').textContent = 'Showing ' + inquiries.length + ' of ' + state.inquiries.length +
      ' inquir' + (state.inquiries.length === 1 ? 'y' : 'ies') + '.';

    if (!inquiries.length) {
      const emptyMessage = state.inquiries.length
        ? 'No inquiries match your search.'
        : 'No inquiries have been submitted yet.';
      tbody.append(el('tr', {}, [
        el('td', { colspan: '5', class: 'sne-empty-cell', text: emptyMessage })
      ]));
      return;
    }

    inquiries.forEach((inquiry) => {
      tbody.append(el('tr', {}, [
        el('td', { text: fmtDateTime(inquiry.submittedAt) }),
        el('td', { text: inquiry.nation || 'Unknown destination' }),
        el('td', {}, [
          el('strong', { text: inquiry.contactName || 'Name not provided' }),
          el('span', { class: 'sne-muted sm', text: inquiry.email || 'Email not provided' })
        ]),
        el('td', {}, [el('div', {
          class: 'sne-inquiry-message',
          text: inquiry.message || 'No message provided.'
        })]),
        el('td', {}, [statusBadge(inquiry.status || 'new')])
      ]));
    });
  }

  function renderAll() {
    renderKpis();
    populateNationFilter();
    populatePackageFilter();
    renderBookings();
    renderPackages();
    renderInventory();
    renderPassengers();
    renderInquiries();
  }

  /* ---------- Generic CRUD form ---------- */
  function buildForm(fields, values) {
    const form = el('form', { class: 'sne-form', novalidate: true, id: 'crudForm' }, [
      el('div', { class: 'form-alert', id: 'crudAlert', tabindex: '-1', role: 'alert', hidden: true })
    ]);
    fields.forEach((f) => {
      const id = 'f-' + f.name;
      const value = values[f.name] === undefined || values[f.name] === null ? (f.default ?? '') : values[f.name];
      let control;

      if (f.type === 'select') {
        control = el('select', { id, disabled: f.disabled }, f.options.map(([v, l]) => el('option', { value: v, text: l })));
        control.value = String(value);
      } else if (f.type === 'textarea') {
        control = el('textarea', { id, rows: '2', maxlength: f.max || 200, disabled: f.disabled });
        control.value = String(value);
      } else if (f.type === 'checkbox') {
        control = el('input', { id, type: 'checkbox', disabled: f.disabled });
        control.checked = Boolean(value);
      } else {
        control = el('input', {
          id, type: f.type || 'text', disabled: f.disabled, min: f.min, max: f.max, step: f.step,
          placeholder: f.placeholder, autocomplete: 'off'
        });
        control.value = String(value);
      }

      if (f.type === 'checkbox') {
        form.append(el('div', { class: 'check' }, [control, el('label', { for: id, text: f.label })]));
      } else {
        form.append(el('div', {}, [
          el('label', { for: id, text: f.label }),
          control,
          f.hint ? el('p', { class: 'sne-hint', text: f.hint }) : null
        ]));
      }
    });
    return form;
  }

  function readForm(fields, form) {
    const out = {};
    fields.forEach((f) => {
      const control = form.querySelector('#f-' + f.name);
      if (!control || control.disabled) return;
      if (f.type === 'checkbox') out[f.name] = control.checked;
      else if (f.type === 'number') out[f.name] = control.value === '' ? '' : Number(control.value);
      else if (f.transform === 'upper') out[f.name] = control.value.trim().toUpperCase();
      else out[f.name] = control.value.trim();
    });
    return out;
  }

  function checkForm(fields, form) {
    clearFieldErrors(form);
    const problems = [];
    fields.forEach((f) => {
      const control = form.querySelector('#f-' + f.name);
      if (!control || control.disabled || !f.rules) return;
      const value = f.type === 'checkbox' ? control.checked : control.value;
      const message = f.rules.map((check) => check(value)).find(Boolean);
      if (message) {
        setFieldError(control, message);
        problems.push(message);
      }
    });
    if (problems.length) {
      const first = form.querySelector('[aria-invalid="true"]');
      if (first) first.focus();
    }
    return problems;
  }

  /* Opens the shared dialog with a form. onSubmit(data) returns a promise. */
  function openCrud({ title, fields, values, submitLabel, onSubmit }) {
    const form = buildForm(fields, values);
    dialog.setTitle(title);
    dialog.setBody([form]);
    const buttons = dialog.setActions([
      { label: 'Cancel', class: 'btn alt', onClick: () => dialog.close() },
      { label: submitLabel, class: 'btn', onClick: () => form.requestSubmit() }
    ]);
    const saveBtn = buttons[1];

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const alertBox = $('#crudAlert', form);
      showFormAlert(alertBox, []);
      const problems = checkForm(fields, form);
      if (problems.length) {
        showFormAlert(alertBox, problems);
        return;
      }
      setBusy(saveBtn, true, 'Saving…');
      try {
        await onSubmit(readForm(fields, form));
        dialog.close();
      } catch (err) {
        const target = err.field && form.querySelector('#f-' + err.field);
        if (target) setFieldError(target, err.message);
        showFormAlert(alertBox, [errorMessage(err)]);
        setBusy(saveBtn, false);
      }
    });

    dialog.open();
  }

  /* ---------- Packages CRUD ---------- */
  function packageFields(existing) {
    return [
      { name: 'code', label: 'Package code', hint: 'Letters, a dash, and two digits. For example MOND-08.',
        disabled: Boolean(existing), transform: 'upper',
        rules: existing ? [] : [R.required('Package code'), (v) => (/^[A-Za-z]{4}-\d{2}$/.test(v.trim()) ? null : 'Use the format MOND-08.')] },
      { name: 'nation', label: 'Nation', rules: [R.required('Nation'), R.minLen(2, 'Nation'), R.maxLen(30, 'Nation')] },
      { name: 'name', label: 'Package name', rules: [R.required('Package name'), R.minLen(5, 'Package name'), R.maxLen(120, 'Package name')] },
      { name: 'dur', label: 'Duration', type: 'select', options: DURATION_OPTIONS.map((d) => [d, d]), default: '3D2N', rules: [] },
      { name: 'base', label: 'Regular price per person (₱)', type: 'number', min: 1000, max: 1000000, step: 1,
        rules: [R.integer(1000, 1000000, 'Regular price')] },
      { name: 'peak', label: 'Peak price per person (₱)', type: 'number', min: 1000, max: 1000000, step: 1,
        rules: [R.integer(1000, 1000000, 'Peak price'),
                (v) => (Number(v) >= Number($('#f-base').value) ? null : 'Peak price should be at least the regular price.')] },
      { name: 'active', label: 'Open for booking', type: 'checkbox', default: true, rules: [] }
    ];
  }

  function openPackageForm(existing) {
    const values = existing ? { ...existing } : { active: true, dur: '3D2N' };
    const fields = packageFields(existing);
    openCrud({
      title: existing ? 'Edit ' + existing.code : 'Add tour package',
      fields,
      values,
      submitLabel: existing ? 'Save package' : 'Create package',
      onSubmit: async (data) => {
        if (existing) await SNE.api.updatePackage(existing.code, data);
        else await SNE.api.createPackage(data);
        toast(existing ? 'Package updated.' : 'Package created.', 'ok');
        await refreshAll();
      }
    });
  }

  async function deletePackage(pkg) {
    const ok = await confirmDialog({
      title: 'Delete ' + pkg.code + '?',
      message: 'This removes the package and all of its departures. Cancelled bookings and their passenger records are removed too. This cannot be undone.',
      confirmLabel: 'Delete package',
      danger: true
    });
    if (!ok) return;
    try {
      await SNE.api.deletePackage(pkg.code);
      toast('Package ' + pkg.code + ' deleted.', 'ok');
      await refreshAll();
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  /* ---------- Slot inventory CRUD ---------- */
  function slotFields(existing) {
    const packageOptions = state.packages.map((p) => [p.code, p.code + ' · ' + p.nation]);
    const fields = [
      { name: 'packageCode', label: 'Package', type: 'select', options: packageOptions, disabled: Boolean(existing), rules: [] },
      { name: 'date', label: 'Departure date', type: 'date', min: SNE.helpers.todayIso(), disabled: Boolean(existing),
        hint: existing ? 'Package and date are fixed once created. Delete and re-add to move a departure.' : '',
        rules: existing ? [] : [R.isoDate('Departure date'), R.notPastDate('Departure date')] },
      { name: 'season', label: 'Season', type: 'select', options: [['Regular', 'Regular price'], ['Peak', 'Peak price']], default: 'Regular', rules: [] },
      { name: 'capacity', label: 'Seat capacity', type: 'number', min: 1, max: 200, step: 1, rules: [R.integer(1, 200, 'Capacity')] },
      { name: 'active', label: 'Open for booking', type: 'checkbox', default: true, rules: [] }
    ];
    return SNE.config.apiBase ? fields.filter((field) => field.name !== 'active') : fields;
  }

  function openSlotForm(existing) {
    if (!state.packages.length) {
      toast('Add a tour package before adding departures.', 'bad');
      return;
    }
    const values = existing
      ? { packageCode: existing.packageCode, date: existing.date, season: existing.season, capacity: existing.capacity, active: existing.active }
      : { packageCode: state.packages[0].code, season: 'Regular', capacity: 12, active: true };
    openCrud({
      title: existing ? 'Edit departure' : 'Add departure',
      fields: slotFields(existing),
      values,
      submitLabel: existing ? 'Save departure' : 'Add departure',
      onSubmit: async (data) => {
        if (existing) await SNE.api.updateSlot(existing.id, { season: data.season, capacity: data.capacity, active: data.active });
        else await SNE.api.createSlot(data);
        toast(existing ? 'Departure updated.' : 'Departure added.', 'ok');
        await refreshAll();
      }
    });
  }

  async function deleteSlot(slot) {
    const ok = await confirmDialog({
      title: 'Delete this departure?',
      message: slot.packageName + ' on ' + fmtDate(slot.date) + '. This cannot be undone.',
      confirmLabel: 'Delete departure',
      danger: true
    });
    if (!ok) return;
    try {
      await SNE.api.deleteSlot(slot.id);
      toast('Departure deleted.', 'ok');
      await refreshAll();
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  /* ---------- Passenger records CRUD ---------- */
  function passengerFields(p) {
    const fields = [
      { name: 'firstName', label: 'First name (as on ID)', rules: [R.required('First name'), R.minLen(2, 'First name'), R.maxLen(40, 'First name'), (v) => (/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/.test(String(v || '').trim()) ? null : 'First name should use letters only.')] },
      { name: 'lastName', label: 'Last name', rules: [R.required('Last name'), R.minLen(2, 'Last name'), R.maxLen(40, 'Last name'), (v) => (/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ.'\- ]*$/.test(String(v || '').trim()) ? null : 'Last name should use letters only.')] },
      { name: 'idNumber', label: 'ID or passport number', rules: [(v) => (!v || /^[A-Za-z0-9-]{4,30}$/.test(v) ? null : 'Use 4 to 30 letters or digits.')] },
      { name: 'emergencyName', label: 'Emergency contact name', rules: [R.maxLen(80, 'Emergency contact name')] },
      { name: 'emergencyPhone', label: 'Emergency contact number', rules: [(v) => (!v || /^\+?[0-9 ()-]{7,30}$/.test(v) ? null : 'Enter a valid contact number.')] },
      { name: 'diet', label: 'Dietary needs or medical notes', type: 'textarea', max: 200, rules: [R.maxLen(200, 'Notes')] }
    ];
    if (p.dobSupported !== false) {
      fields.splice(2, 0, { name: 'dob', label: 'Date of birth', type: 'date', max: SNE.helpers.todayIso(), rules: [(v) => (!v || v <= SNE.helpers.todayIso() ? null : 'Date of birth cannot be in the future.')] });
    }
    return fields;
  }

  function openPassengerForm(p) {
    openCrud({
      title: 'Edit passenger record',
      fields: passengerFields(p),
      values: { firstName: SNE.helpers.splitName(p.name).firstName || p.firstName, lastName: SNE.helpers.splitName(p.name).lastName || p.lastName, dob: p.dob, idNumber: p.idNumber, emergencyName: p.emergencyName, emergencyPhone: p.emergencyPhone, diet: p.diet },
      submitLabel: 'Save record',
      onSubmit: async (data) => {
        await SNE.api.updatePassenger(p.id, data);
        toast('Passenger record saved.', 'ok');
        await refreshAll();
      }
    });
  }

  async function deletePassenger(p) {
    const ok = await confirmDialog({
      title: 'Delete this passenger record?',
      message: (p.name || 'This traveler') + ' on booking ' + p.bookingRef + '. This removes the record only. The booking’s traveler count and price stay the same. This cannot be undone.',
      confirmLabel: 'Delete record',
      danger: true
    });
    if (!ok) return;
    try {
      await SNE.api.deletePassenger(p.id);
      toast('Passenger record deleted.', 'ok');
      await refreshAll();
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  /* ---------- Wiring ---------- */
  function bindEvents() {
    $('#bqSearch').addEventListener('input', (event) => {
      clearTimeout(searchTimer);
      const value = event.target.value.trim();
      searchTimer = setTimeout(() => {
        state.bookingFilters.q = value;
        refreshBookings();
      }, 250);
    });
    $('#bqStatus').addEventListener('change', (event) => {
      state.bookingFilters.status = event.target.value;
      refreshBookings();
    });
    $('#bqNation').addEventListener('change', (event) => {
      state.bookingFilters.nation = event.target.value;
      refreshBookings();
    });
    $('#bqReset').addEventListener('click', () => {
      state.bookingFilters = { q: '', status: '', nation: '' };
      $('#bqSearch').value = '';
      $('#bqStatus').value = '';
      $('#bqNation').value = '';
      refreshBookings();
    });

    $('#addPackageBtn').addEventListener('click', () => openPackageForm(null));
    $('#addSlotBtn').addEventListener('click', () => openSlotForm(null));
    $('#invPackage').addEventListener('change', renderInventory);

    $('#prSearch').addEventListener('input', (event) => {
      clearTimeout(searchTimer);
      const value = event.target.value.trim();
      searchTimer = setTimeout(() => {
        state.passengerQuery = value;
        refreshPassengers();
      }, 250);
    });

    $('#inqSearch').addEventListener('input', (event) => {
      state.inquiryQuery = event.target.value.trim().toLowerCase();
      renderInquiries();
    });

    $('#refreshBtn').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      setBusy(button, true, 'Refreshing…');
      try {
        await refreshAll();
      } finally {
        setBusy(button, false);
      }
    });
  }

  let eventsBound = false;

  async function init() {
    const session = await SNE.api.session().catch(() => null);
    if (!session || !['director', 'admin'].includes(session.role)) {
      SNE.go('director-login');
      return;
    }
    SNE.syncAccountNav(session);
    $('#dashWelcome').textContent = 'Signed in as ' + session.name + '. Live figures for bookings, packages, departures, and travelers.';
    if (!eventsBound) {
      bindEvents();
      eventsBound = true;
    }
    await refreshAll();
  }

  SNE.onRoute('dashboard', init);
})();

/* ---- start router ---- */
(function () {
  'use strict';
  if (document.querySelector('.portal-view')) window.SNE.startRouter();
})();