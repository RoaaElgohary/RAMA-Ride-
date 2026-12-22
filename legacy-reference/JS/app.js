// RAMA Ride - Main Application JavaScript v3.0
// COMPLETE UPDATE: Seat capacity, realistic prices, removed routes, brand colors, profile page, auth fixes
(function() {
  'use strict';

  const Storage = {
    get(key) {
      try { const item = localStorage.getItem(key); return item ? JSON.parse(item) : null; }
      catch (e) { console.warn('Storage get error:', e); return null; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) { console.warn('Storage set error:', e); return false; }
    },
    remove(key) { localStorage.removeItem(key); }
  };

  // ===== AUTH SYSTEM =====
  const Auth = {
    CURRENT_USER_KEY: 'rama_current_user',
    USERS_KEY: 'rama_users',
    init() { this.updateNavbar(); },
    getCurrentUser() { return Storage.get(this.CURRENT_USER_KEY); },
    getAllUsers() { return Storage.get(this.USERS_KEY) || []; },
    register(userData) {
      const users = this.getAllUsers();
      if (users.find(u => u.email === userData.email || u.phone === userData.phone)) {
        return { success: false, message: 'Email or phone already registered.' };
      }
      users.push(userData);
      Storage.set(this.USERS_KEY, users);
      Storage.set(this.CURRENT_USER_KEY, userData);
      return { success: true, message: 'Account created successfully!' };
    },
    login(email, password) {
      const normalized = String(email || '').trim().toLowerCase();
      let user = this.getAllUsers().find(u => String(u.email || '').toLowerCase() === normalized && u.password === password);
      // Demo staff accounts for the front-end prototype. Replace with backend auth in production.
      if (!user && normalized === 'admin@ramaride.com' && password === 'admin123') {
        user = { fullName: 'RAMA Admin', email: normalized, password, type: 'admin', createdAt: '2026-01-01T00:00:00.000Z' };
      }
      if (!user && normalized === 'driver@ramaride.com' && password === 'driver123') {
        user = { fullName: 'RAMA Driver', email: normalized, password, type: 'driver', createdAt: '2026-01-01T00:00:00.000Z' };
      }
      if (!user) return { success: false, message: 'Invalid email or password.' };
      Storage.set(this.CURRENT_USER_KEY, user);
      return { success: true, message: 'Login successful!', user };
    },
    logout() { Storage.remove(this.CURRENT_USER_KEY); window.location.href = 'index.html'; },
    updateCurrentUser(patch) { const current=this.getCurrentUser(); if(!current)return false; const updated={...current,...patch}; Storage.set(this.USERS_KEY,this.getAllUsers().map(u=>u.email===current.email?updated:u)); Storage.set(this.CURRENT_USER_KEY,updated); return true; },
    isLoggedIn() { return !!this.getCurrentUser(); },
    updateNavbar() {
      const user = this.getCurrentUser();
      document.querySelectorAll('[data-auth]').forEach(el => {
        if (el.dataset.auth === 'logged-in') el.style.display = user ? '' : 'none';
        else if (el.dataset.auth === 'logged-out') el.style.display = user ? 'none' : '';
      });

      document.querySelectorAll('[data-user-name]').forEach(el => {
        el.textContent = user ? (user.fullName || user.name || 'User') : 'Guest';
      });

      document.querySelectorAll('.avatar-placeholder-sm').forEach(el => {
        if (user?.photo) {
          el.innerHTML = `<img src="${user.photo}" alt="Profile photo" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
        } else {
          el.innerHTML = '<i class="bi bi-person-fill"></i>';
        }
      });

      // Keep each role inside its own navigation/view.
      if (user) {
        const isDriver = user.type === 'driver';
        const isAdmin = user.type === 'admin';
        const isStaff = ['driver', 'admin'].includes(user.type);

        document.querySelectorAll('a[href="index.html"]').forEach(a => {
          if (isDriver) a.href = 'driver-dashboard.html';
          else if (isAdmin) a.href = 'admin-dashboard.html';
        });

        document.querySelectorAll('a[href="profile.html"]').forEach(a => {
          if (isDriver) a.href = 'driver-profile.html';
        });

        document.querySelectorAll('a[href="dashboard.html"], a[href="my-bookings.html"], a[href="rating.html"]').forEach(a => {
          if (isStaff) {
            const item = a.closest('.nav-item');
            if (item) item.style.display = 'none';
            else a.style.display = 'none';
          }
        });

        document.querySelectorAll('a[href="driver-dashboard.html"]').forEach(a => {
          a.style.display = isDriver ? '' : 'none';
        });
      }
    }
  };

  // ===== SEAT CAPACITY SYSTEM =====
  const SeatSystem = {
    SEATS_KEY: 'rama_seat_availability',
    DEFAULT_CAPACITY: 14,

    init() {
      // Initialize seat counts for all routes if not already set
      const existing = Storage.get(this.SEATS_KEY);
      if (!existing) {
        const initialSeats = {};
        ALL_ROUTES.forEach(route => {
          initialSeats[route.id] = route.capacity || this.DEFAULT_CAPACITY;
        });
        Storage.set(this.SEATS_KEY, initialSeats);
      }
    },

    getSeats(routeId) {
      const seats = Storage.get(this.SEATS_KEY) || {};
      return seats[routeId] !== undefined ? seats[routeId] : this.DEFAULT_CAPACITY;
    },

    bookSeat(routeId) {
      const seats = Storage.get(this.SEATS_KEY) || {};
      if (seats[routeId] > 0) {
        seats[routeId]--;
        Storage.set(this.SEATS_KEY, seats);
        return { success: true, remaining: seats[routeId] };
      }
      return { success: false, remaining: 0 };
    },

    releaseSeat(routeId) {
      const seats = Storage.get(this.SEATS_KEY) || {};
      const route = ALL_ROUTES.find(r => r.id === routeId);
      const maxCapacity = route ? (route.capacity || this.DEFAULT_CAPACITY) : this.DEFAULT_CAPACITY;
      if (seats[routeId] < maxCapacity) {
        seats[routeId]++;
        Storage.set(this.SEATS_KEY, seats);
      }
    },

    isFull(routeId) {
      return this.getSeats(routeId) <= 0;
    },

    resetAll() {
      const initialSeats = {};
      ALL_ROUTES.forEach(route => {
        initialSeats[route.id] = route.capacity || this.DEFAULT_CAPACITY;
      });
      Storage.set(this.SEATS_KEY, initialSeats);
    }
  };

  // ===== BOOKING SYSTEM - FIXED WITH ID TRACKING & SEAT CAPACITY =====
  const Booking = {
    BOOKINGS_KEY: 'rama_bookings',
    SELECTED_BOOKING_ID_KEY: 'rama_selected_booking_id',
    PENDING_TRIP_KEY: 'rama_pending_trip',

    getAll() { return Storage.get(this.BOOKINGS_KEY) || []; },
    getById(bookingId) {
      return this.getAll().find(b => b.id === bookingId) || null;
    },
    getPaymentSummary(bookingId) {
      const b = this.getById(bookingId);
      if (!b) return null;
      return { method: b.paymentMethod || 'Cash', status: b.paymentStatus || (b.paymentMethod === 'Cash' ? 'Pay on arrival' : 'Paid'), amount: b.totalPrice || '0 EGP', reference: b.paymentReference || null };
    },
    getMyBookings() {
      const user = Auth.getCurrentUser();
      if (!user) return [];
      return this.getAll().filter(b => b.userEmail === user.email);
    },
    create(bookingData) {
      const bookings = this.getAll();
      const bookingId = 'BK' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
      bookingData.id = bookingId;
      bookingData.createdAt = new Date().toISOString();
      bookingData.status = 'Confirmed';
      const user = Auth.getCurrentUser();
      if (user) { bookingData.userEmail = user.email; bookingData.userName = user.fullName || user.name; }
      bookings.push(bookingData);
      Storage.set(this.BOOKINGS_KEY, bookings);
      Storage.set(this.SELECTED_BOOKING_ID_KEY, bookingId);
      Rewards.awardBooking();
      Notifications.add(`Your trip ${bookingData.trip?.route||''} has been confirmed.`, 'success', bookingData.userEmail);
      return bookingData;
    },
    setPendingTrip(tripData) {
      Storage.set(this.PENDING_TRIP_KEY, tripData);
    },
    getPendingTrip() {
      return Storage.get(this.PENDING_TRIP_KEY);
    },
    clearPendingTrip() {
      Storage.remove(this.PENDING_TRIP_KEY);
    },
    setSelectedBookingId(bookingId) {
      Storage.set(this.SELECTED_BOOKING_ID_KEY, bookingId);
    },
    getSelectedBookingId() { return Storage.get(this.SELECTED_BOOKING_ID_KEY); },
    cancel(bookingId) { const user=Auth.getCurrentUser(); if(!user)return {success:false,message:'Please log in first.'}; const bookings=this.getAll(); const b=bookings.find(x=>x.id===bookingId&&x.userEmail===user.email); if(!b)return {success:false,message:'Booking not found.'}; if(b.status!=='Confirmed')return {success:false,message:'This booking cannot be cancelled.'}; const age=(Date.now()-new Date(b.createdAt).getTime())/60000; if(age>60)return {success:false,message:'Cancellation is available within 60 minutes of booking in this demo.'}; b.status='Cancelled'; b.cancelledAt=new Date().toISOString(); Storage.set(this.BOOKINGS_KEY,bookings); if(b.trip?.routeId)SeatSystem.releaseSeat(b.trip.routeId); Notifications.add(`Your trip ${b.trip?.route||''} was cancelled.`, 'warning', user.email); return {success:true,booking:b}; }
  };

  const Rating = {
    RATINGS_KEY: 'rama_ratings',
    getAll() { return Storage.get(this.RATINGS_KEY) || []; },
    getMyRatings() {
      const user = Auth.getCurrentUser();
      if (!user) return [];
      return this.getAll().filter(r => r.userEmail === user.email);
    },
    getAllPublic() { return this.getAll(); },
    create(ratingData) {
      const ratings = this.getAll();
      const user = Auth.getCurrentUser();
      ratingData.id = 'RT' + Date.now();
      ratingData.createdAt = new Date().toISOString();
      ratingData.userEmail = user ? user.email : 'guest';
      ratingData.userName = user ? (user.fullName || user.name) : 'Guest';
      ratings.push(ratingData);
      Storage.set(this.RATINGS_KEY, ratings);
      return ratingData;
    }
  };

  // ===== REWARDS / NOTIFICATIONS / TRIP STATUS =====
  const Rewards = {
    KEY: 'rama_rewards',
    get() { const u = Auth.getCurrentUser(); if (!u) return {points:0, history:[]}; const all=Storage.get(this.KEY)||{}; return all[u.email]||{points:0,history:[]}; },
    add(points, reason) { const u=Auth.getCurrentUser(); if(!u)return; const all=Storage.get(this.KEY)||{}; const r=all[u.email]||{points:0,history:[]}; r.points += points; r.history.unshift({points,reason,date:new Date().toISOString()}); all[u.email]=r; Storage.set(this.KEY,all); },
    awardBooking() { this.add(10,'Trip booking'); },
    awardRating() { this.add(5,'Trip rating'); }
  };

  const Notifications = {
    KEY: 'rama_notifications',
    getAll() { return Storage.get(this.KEY)||[]; },
    getMine() { const u=Auth.getCurrentUser(); return u ? this.getAll().filter(n=>n.userEmail===u.email) : []; },
    add(message,type='info',userEmail=null) { const u=Auth.getCurrentUser(); const email=userEmail||(u&&u.email); if(!email)return; const list=this.getAll(); list.unshift({id:'N'+Date.now()+Math.random().toString(36).slice(2,6),message,type,userEmail:email,createdAt:new Date().toISOString(),read:false}); Storage.set(this.KEY,list); },
    markRead(id) { const list=this.getAll(); const n=list.find(x=>x.id===id); if(n)n.read=true; Storage.set(this.KEY,list); },
    unreadCount(){return this.getMine().filter(n=>!n.read).length;}
  };

  const TripStatus = {
    get(booking) {
      if (!booking || booking.status==='Cancelled') return 'Cancelled';
      if (booking.tripStatus==='Completed' || booking.status==='Completed') return 'Completed';
      if (booking.tripStatus==='On the way') return 'On the way';
      if (booking.tripStatus==='Boarding' || booking.status==='Boarding') return 'Boarding';
      const created = new Date(booking.createdAt || Date.now());
      const mins = (Date.now()-created.getTime())/60000;
      if (mins < 1) return 'Upcoming';
      if (mins < 5) return 'Boarding';
      if (mins < 20) return 'On the way';
      return 'Completed';
    }
  };

  const Validator = {
    email(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); },
    phone(phone) { return /^01[0-9]{9}$/.test(phone.replace(/\s/g, '')); },
    password(pw) { return pw.length >= 6; },
    required(value) { return value && value.trim().length > 0; }
  };

  function showAlert(message, type, container) {
    const existing = container ? container.querySelector('.alert') : document.querySelector('.alert');
    if (existing) existing.remove();
    const el = document.createElement('div');
    el.className = `alert alert-${type || 'danger'} alert-custom alert-dismissible fade show`;
    el.innerHTML = `${message} <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>`;
    if (container) container.insertBefore(el, container.firstChild);
    else { const main = document.querySelector('main') || document.querySelector('.container'); if (main) main.insertBefore(el, main.firstChild); }
    setTimeout(() => { if (el.parentNode) el.remove(); }, 5000);
  }

  function showToast(message, type) {
    const toast = document.createElement('div');
    toast.style.cssText = `position:fixed;top:20px;right:20px;z-index:9999;background:${type==='success'?'#149a8a':'#dc3545'};color:#fff;padding:14px 24px;border-radius:12px;font-weight:500;box-shadow:0 4px 20px rgba(0,0,0,0.15);animation:fadeInUp 0.3s ease;`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => { if (toast.parentNode) toast.remove(); }, 3000);
  }

  // ===== AUTH GUARD =====
  function requireAuth(redirectUrl) {
    if (!Auth.isLoggedIn()) {
      showToast('You must log in first to book a trip.', 'error');
      sessionStorage.setItem('rama_redirect_after_login', redirectUrl || window.location.href);
      setTimeout(() => { window.location.href = 'sign-in.html'; }, 1500);
      return false;
    }
    return true;
  }

  // ===== LOGIN BLOCKER UI =====
  function showLoginBlocker() {
    const blocker = document.createElement('div');
    blocker.className = 'login-blocker';
    blocker.id = 'loginBlocker';
    blocker.innerHTML = `
      <div class="login-blocker-card">
        <div class="icon-lock"><i class="bi bi-lock-fill"></i></div>
        <h3>Login Required</h3>
        <p>You must log in first to book a trip. Please sign in to continue.</p>
        <a href="sign-in.html" class="btn btn-main">Sign In</a>
        <p class="mt-3 small text-muted">Don't have an account? <a href="cheak.html" style="color:#149a8a;">Create one</a></p>
      </div>
    `;
    document.body.appendChild(blocker);
    return blocker;
  }

  // ===== ALL ROUTES - REALISTIC PRICES & TIMES =====
  const ALL_ROUTES = [
    { id: 'R1', name: 'Farskor → Damietta', from: 'Farskor', to: 'Damietta', time: '25 mins', price: '15 EGP', vehicle: 'Bus', capacity: 14, distance: '18 km' },
    { id: 'R2', name: 'Damietta → Mansoura', from: 'Damietta', to: 'Mansoura', time: '55 mins', price: '35 EGP', vehicle: 'Bus', capacity: 14, distance: '55 km' },
    { id: 'R3', name: 'Kafr Saad → Damietta', from: 'Kafr Saad', to: 'Damietta', time: '20 mins', price: '12 EGP', vehicle: 'Bus', capacity: 14, distance: '15 km' },
    { id: 'R4', name: 'Ras El Bar → Damietta', from: 'Ras El Bar', to: 'Damietta', time: '35 mins', price: '20 EGP', vehicle: 'Bus', capacity: 14, distance: '28 km' },
    { id: 'R5', name: 'Damietta → Cairo', from: 'Damietta', to: 'Cairo', time: '2h 30m', price: '120 EGP', vehicle: 'Bus', capacity: 14, distance: '210 km' },
    { id: 'R6', name: 'Damietta → New Damietta', from: 'Damietta', to: 'New Damietta', time: '15 mins', price: '10 EGP', vehicle: 'Bus', capacity: 14, distance: '12 km' },
    { id: 'R7', name: 'Port Said → New Damietta', from: 'Port Said', to: 'New Damietta', time: '1h 15m', price: '65 EGP', vehicle: 'Bus', capacity: 14, distance: '95 km' },
  ];

  // ===== FIXED ROUTES (subset for display) =====
  const FIXED_ROUTES = ALL_ROUTES;

  // ===== ROLE / ACCESS CONTROL =====
  function isDriver() {
    return Auth.getCurrentUser()?.type === 'driver';
  }

  function isAdmin() {
    return Auth.getCurrentUser()?.type === 'admin';
  }

  function requirePassengerPage(redirect = 'index.html') {
    const user = Auth.getCurrentUser();
    if (!user) {
      sessionStorage.setItem('rama_redirect_after_login', window.location.pathname.split('/').pop() || redirect);
      showLoginBlocker();
      return false;
    }
    if (['driver', 'admin'].includes(user.type)) {
      window.location.href = user.type === 'driver' ? 'driver-dashboard.html' : 'admin-dashboard.html';
      return false;
    }
    return true;
  }

  function protectRolePages(page) {
    const user = Auth.getCurrentUser();

    if (page.includes('driver-dashboard') || page.includes('driver-profile')) {
      if (!user) { window.location.href = 'sign-in.html'; return false; }
      if (user.type !== 'driver') {
        window.location.href = user.type === 'admin' ? 'admin-dashboard.html' : 'dashboard.html';
        return false;
      }
    }

    if (page === 'index.html' || page === 'trips' || page === '') {
      if (user?.type === 'driver') { window.location.href = 'driver-dashboard.html'; return false; }
      if (user?.type === 'admin') { window.location.href = 'admin-dashboard.html'; return false; }
    }

    if (['booking.html', 'finally-booking.html', 'Account.html', 'my-bookings.html', 'rating.html'].includes(page)) {
      if (!requirePassengerPage()) return false;
    }

    return true;
  }

  // ===== PAGE INITIALIZERS =====
  const PageInit = {
    index() {
      if (!protectRolePages('index.html')) return;

      SeatSystem.init();
      renderFixedRoutes();
      renderAvailableTrips();

      const runSearch = () => {
        const normalize = value => String(value || '').trim().toLowerCase();
        const pickup = normalize(document.getElementById('pickupInput')?.value);
        const destination = normalize(document.getElementById('destInput')?.value);
        const timeFilter = document.getElementById('timeFilter')?.value || '';
        const seatFilter = parseInt(document.getElementById('seatFilter')?.value || '0', 10);
        const cards = Array.from(document.querySelectorAll('#availableTripsContainer .rama-trip-pro'));

        let found = 0;
        cards.forEach(card => {
          const route = ALL_ROUTES.find(r => r.id === card.dataset.routeId);
          if (!route) return;

          const routeText = normalize(`${route.name} ${route.from} ${route.to}`);
          const matchesPickup = !pickup || normalize(route.from).includes(pickup) || routeText.includes(pickup);
          const matchesDestination = !destination || normalize(route.to).includes(destination) || routeText.includes(destination);
          const timeText = normalize(route.time);
          const matchesTime = !timeFilter ||
            (timeFilter === 'morning' && /\b(am|morning)\b/.test(timeText)) ||
            (timeFilter === 'afternoon' && /\b(12|1|2|3|4)\b/.test(timeText)) ||
            (timeFilter === 'evening' && /\b(5|6|7|8|9|10|11|pm|evening)\b/.test(timeText));
          const matchesSeats = !seatFilter || SeatSystem.getSeats(route.id) >= seatFilter;
          const visible = matchesPickup && matchesDestination && matchesTime && matchesSeats;

          card.style.display = visible ? '' : 'none';
          if (visible) found++;
        });

        const hasFilters = pickup || destination || timeFilter || seatFilter;
        document.querySelectorAll('#fixedRoutesContainer > div').forEach(el => {
          el.style.display = hasFilters ? 'none' : '';
        });

        let empty = document.getElementById('searchEmptyState');
        if (hasFilters && !found) {
          if (!empty) {
            empty = document.createElement('div');
            empty.id = 'searchEmptyState';
            empty.className = 'alert alert-light border text-center mt-3';
            document.getElementById('availableTripsContainer')?.appendChild(empty);
          }
          empty.innerHTML = '<i class="bi bi-search me-2"></i>No trips found for your search.';
        } else {
          empty?.remove();
        }

        if (hasFilters) {
          document.getElementById('availableTripsContainer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };

      const searchBtn = document.getElementById('searchBtn');
      searchBtn?.addEventListener('click', runSearch);

      ['pickupInput', 'destInput'].forEach(id => {
        document.getElementById(id)?.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); runSearch(); }
        });
      });
      ['timeFilter', 'seatFilter'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', runSearch);
      });

      // Book buttons for available trips
      document.querySelectorAll('.bookBtn, .rama-book-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          if (!requireAuth('booking.html')) return;
          const tripCard = e.target.closest('.rama-trip-pro');
          if (tripCard) {
            const timeText = tripCard.querySelector('strong')?.textContent || '';
            const routeText = tripCard.querySelector('.text-muted.small')?.textContent || '';
            const priceText = tripCard.querySelector('.rama-price-pro')?.textContent || '';
            const routeId = tripCard.dataset.routeId;

            // Check seat availability
            if (routeId && SeatSystem.isFull(routeId)) {
              showToast('This trip is fully booked. No seats available.', 'error');
              return;
            }

            const pendingTrip = {
              pendingId: 'PEND_' + Date.now(),
              time: timeText,
              route: routeText,
              price: priceText,
              routeId: routeId,
              source: 'available_trips'
            };
            Booking.setPendingTrip(pendingTrip);
            window.location.href = 'booking.html';
          }
        });
      });
    },

    login() {
      const form = document.getElementById('signupForm');
      if (!form) return;
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const inputs = form.querySelectorAll('input, select');
        const fullName = inputs[0]?.value.trim();
        const phone = inputs[1]?.value.trim().replace(/\s/g, '');
        const email = inputs[2]?.value.trim();
        const university = inputs[3]?.value;
        const password = inputs[4]?.value;
        const confirm = inputs[5]?.value;
        if (!Validator.required(fullName)) return showAlert('Full name is required.', 'danger', form);
        if (!Validator.phone(phone)) return showAlert('Enter a valid Egyptian phone number (01XXXXXXXXX).', 'danger', form);
        if (!Validator.email(email)) return showAlert('Enter a valid email address.', 'danger', form);
        if (!university) return showAlert('Please select your university.', 'danger', form);
        if (!Validator.password(password)) return showAlert('Password must be at least 6 characters.', 'danger', form);
        if (password !== confirm) return showAlert('Passwords do not match.', 'danger', form);
        const result = Auth.register({ fullName, phone, email, university, password, type: 'student', createdAt: new Date().toISOString() });
        if (result.success) { showToast(result.message, 'success'); setTimeout(() => window.location.href = 'index.html', 1000); }
        else showAlert(result.message, 'danger', form);
      });
    },

    signin() {
      const form = document.getElementById('signinForm');
      if (!form) return;
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('signinEmail')?.value.trim();
        const password = document.getElementById('signinPassword')?.value;
        if (!email || !password) { showAlert('Please enter email and password.', 'danger', form); return; }
        const result = Auth.login(email, password);
        if (result.success) {
          showToast(result.message, 'success');
          const redirect = sessionStorage.getItem('rama_redirect_after_login');
          sessionStorage.removeItem('rama_redirect_after_login');
          setTimeout(() => window.location.href = redirect || 'index.html', 1000);
        } else showAlert(result.message, 'danger', form);
      });
    },
login3() {
  const form = document.getElementById('contactform');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    const name = document.getElementById('name')?.value.trim();
    const phone = document.getElementById('phone')?.value.trim().replace(/\s/g, '');
    const email = document.getElementById('email')?.value.trim();
    const password = document.getElementById('password')?.value;
    const confirmPassword = document.getElementById('confirmPassword')?.value;

    if (!Validator.required(name))
      return showAlert('Full name is required.', 'danger', form);

    if (!Validator.phone(phone))
      return showAlert('Enter a valid Egyptian phone number.', 'danger', form);

    if (!Validator.email(email))
      return showAlert('Enter a valid email address.', 'danger', form);

    if (!Validator.password(password))
      return showAlert('Password must be at least 6 characters.', 'danger', form);

    if (password !== confirmPassword)
      return showAlert('Passwords do not match.', 'danger', form);

    const result = Auth.register({
      fullName: name,
      phone,
      email,
      password,
      type: 'public_user',
      createdAt: new Date().toISOString()
    });

    if (result.success) {
      showToast('Public User account created successfully!', 'success');

      setTimeout(() => {
        window.location.href = 'index_Public User.html';
      }, 1000);

    } else {
      showAlert(result.message, 'danger', form);
    }
  });
},
login4() {
  const form = document.getElementById('contactform');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();

    const name = document.getElementById('name')?.value.trim();
    const phone = document.getElementById('phone')?.value.trim().replace(/\s/g, '');
    const email = document.getElementById('email')?.value.trim();
    const password = document.getElementById('password')?.value;
    const confirmPassword = document.getElementById('confirmPassword')?.value;

    if (!Validator.required(name))
      return showAlert('Full name is required.', 'danger', form);

    if (!Validator.phone(phone))
      return showAlert('Enter a valid Egyptian phone number.', 'danger', form);

    if (!Validator.email(email))
      return showAlert('Enter a valid email address.', 'danger', form);

    if (!Validator.password(password))
      return showAlert('Password must be at least 6 characters.', 'danger', form);

    if (password !== confirmPassword)
      return showAlert('Passwords do not match.', 'danger', form);

    const result = Auth.register({
      fullName: name,
      phone,
      email,
      password,
      type: 'investor',
      createdAt: new Date().toISOString()
    });

    if (result.success) {
      showToast('Investor account created successfully!', 'success');

      setTimeout(() => {
        window.location.href = 'investors.html';
      }, 1000);

    } else {
      showAlert(result.message, 'danger', form);
    }
  });
},

    category() {
      const cards = document.querySelectorAll('.selectable-card');
      const continueBtn = document.getElementById('continueBtn');
      let selected = null;
      cards.forEach(card => {
        card.addEventListener('click', () => {
          cards.forEach(c => c.classList.remove('selected'));
          card.classList.add('selected');
          selected = card;
          if (continueBtn) continueBtn.style.display = 'inline-block';
        });
      });
      if (continueBtn) {
        continueBtn.addEventListener('click', () => {
          if (!selected) { showToast('Please select an account type', 'error'); return; }
          const isStudent = selected.querySelector('h5')?.textContent.includes('Student');
          window.location.href = isStudent ? 'login.html' : 'login3.html';
        });
      }
    },

    cheak() {
      const userCard = document.getElementById('userCard');
      const investorCard = document.getElementById('investorCard');
      if (userCard) userCard.addEventListener('click', () => window.location.href = 'login.html');
      if (investorCard) investorCard.addEventListener('click', () => window.location.href = 'login3.html');
    },

    booking() {
      if (!requirePassengerPage('booking.html')) return;
      const pendingTrip=Booking.getPendingTrip();
      if(!pendingTrip){showToast('Please select a trip first.','error');setTimeout(()=>window.location.href='index.html',800);return;}
      const routeEl=document.querySelector('.col-md-8 h5.fw-bold'), routeDesc=document.querySelector('.col-md-8 p.text-muted');
      const basePrice=document.getElementById('bookingBasePrice'), totalPrice=document.getElementById('bookingTotal');
      if(routeEl)routeEl.textContent=pendingTrip.route||'Daily Student Shuttle';
      if(routeDesc)routeDesc.textContent=pendingTrip.route||'Select your route';
      const priceNum=parseFloat(String(pendingTrip.price||'45').replace(/[^0-9.]/g,''))||45;
      if(basePrice)basePrice.textContent=priceNum.toFixed(2)+' EGP';
      if(totalPrice)totalPrice.textContent=Math.max(0,priceNum-5+2).toFixed(2)+' EGP';
      const btn=document.querySelector('.bookBtn');
      if(btn){btn.textContent='Continue to Confirmation →';btn.addEventListener('click',e=>{e.preventDefault();window.location.href='finally-booking.html';});}
    },

    finallyBooking() {
      if (!requirePassengerPage('finally-booking.html')) return;
      const bookingId = Booking.getSelectedBookingId();
      const booking = bookingId ? Booking.getById(bookingId) : null;

      if (booking && booking.trip) {
        const tripSummary = document.querySelector('.trip-summary');
        if (tripSummary) {
          const h3 = tripSummary.querySelector('h3');
          const locations = tripSummary.querySelectorAll('.location');
          if (h3) {
            const priceSpan = h3.querySelector('.price');
            if (priceSpan) priceSpan.textContent = booking.trip.price || 'EGP 35.00';
          }
          if (locations.length >= 2 && booking.trip.route) {
            const parts = booking.trip.route.split('→');
            if (parts.length === 2) {
              locations[0].innerHTML = `<span class="dot"></span> ${parts[0].trim()}`;
              locations[1].innerHTML = `<span class="dot"></span> ${parts[1].trim()}`;
            }
          }
        }
        const destEl = document.getElementById('finalDestination');
        if (destEl && booking.trip.route) {
          const parts = booking.trip.route.split('→');
          if (parts.length === 2) destEl.textContent = parts[1].trim();
        }
      }

      const confirmBtn = document.querySelector('.confirm-btn');
      const confirmCard = document.getElementById('confirmCard');
      if (confirmBtn) {
        confirmBtn.addEventListener('click', () => {
          if (!Auth.isLoggedIn()) {
            showToast('You must log in first to book a trip.', 'error');
            window.location.href = 'sign-in.html';
            return;
          }
          confirmBtn.style.display = 'none';
          if (confirmCard) confirmCard.classList.add('show');
          showToast('Booking confirmed!', 'success');
        });
      }
    },

    dashboard() { initDashboardPage(); },
    driverDashboard() { initDriverDashboard(); },

    account() {
      const bookingId = Booking.getSelectedBookingId();
      const booking = bookingId ? Booking.getById(bookingId) : null;
      if (booking && booking.trip) {
        const titleEl = document.querySelector('h2.fw-bold');
        const priceBadge = document.querySelector('.price-badge');
        const pickupEl = document.getElementById('detailPickup');
        const destEl = document.getElementById('detailDestination');
        const timeEl = document.getElementById('detailTime');
        const seatPriceEl = document.getElementById('detailSeatPrice');
        const totalPriceEl = document.getElementById('detailTotalPrice');

        if (titleEl) titleEl.textContent = booking.trip.route || 'Trip Details';
        if (priceBadge) priceBadge.textContent = booking.trip.price || '35 EGP';

        if (booking.trip.route) {
          const parts = booking.trip.route.split('→');
          if (parts.length === 2) {
            if (pickupEl) pickupEl.textContent = parts[0].trim();
            if (destEl) destEl.textContent = parts[1].trim();
          }
        }
        if (booking.trip.time && timeEl) timeEl.textContent = booking.trip.time;

        const priceNum = parseFloat((booking.trip.price || '35 EGP').replace(/[^0-9.]/g, '')) || 35;
        if (seatPriceEl) seatPriceEl.textContent = priceNum.toFixed(2) + ' EGP';
        if (totalPriceEl) totalPriceEl.textContent = (priceNum + 2.50).toFixed(2) + ' EGP';
      }

      const bookBtn = document.querySelector('.summary .btn-success');
      if (bookBtn) {
        bookBtn.addEventListener('click', (e) => {
          e.preventDefault();
          if (!requireAuth('booking.html')) return;
          const tripData = {
            route: 'Damietta → Mansoura',
            price: '37.50 EGP',
            time: '07:30 AM',
            date: new Date().toLocaleDateString()
          };
          Booking.setPendingTrip(tripData);
          window.location.href = 'booking.html';
        });
      }
    },

    myBookings() {
      const container=document.getElementById('bookingsContainer');
      if(!container)return;
      if(!Auth.isLoggedIn()){showLoginBlocker();return;}
      const bookings=Booking.getMyBookings();
      if(!bookings.length){container.innerHTML='<div class="text-center py-5"><i class="bi bi-calendar-x fs-1 text-muted"></i><p class="text-muted mt-3">No bookings yet. <a href="index.html">Book a trip now</a></p></div>';return;}
      let html='<div class="table-responsive"><table class="booking-table"><thead><tr><th>Booking ID</th><th>Trip</th><th>Date</th><th>Price</th><th>Status</th><th>Action</th></tr></thead><tbody>';
      bookings.slice().reverse().forEach(b=>{
        const cancel=b.status==='Confirmed'?`<button class="btn btn-sm btn-outline-danger rounded-pill" onclick="cancelBooking('${b.id}')">Cancel</button>`:'';
        const cls=b.status==='Cancelled'?'status-cancelled':'status-confirmed';
        html+=`<tr><td>${b.id}</td><td>${b.trip?.route||'N/A'}</td><td>${new Date(b.createdAt).toLocaleDateString()}</td><td>${b.totalPrice||'N/A'}</td><td><span class="status-badge ${cls}">${b.status}</span></td><td class="d-flex gap-2"><button class="btn btn-sm btn-success rounded-pill" onclick="viewBookingDetails('${b.id}')">View</button><button class="btn btn-sm btn-outline-dark rounded-pill" onclick="openTicket('${b.id}')">Ticket</button>${cancel}</td></tr>`;
      });
      container.innerHTML=html+'</tbody></table></div>';
    },
  

    rating() { initRatingPage(); },

    profile() { initProfilePage(); },
    ticket() { initTicketPage(); },
    admin() { initAdminPage(); },

    investors() {
  if (typeof renderBuses === "function") {
    renderBuses();
  }
}
  };

  function renderFixedRoutes() {
    const container = document.getElementById('fixedRoutesContainer');
    if (!container) return;

    container.innerHTML = FIXED_ROUTES.map(route => {
      const isFull = SeatSystem.isFull(route.id);
      const remainingSeats = SeatSystem.getSeats(route.id);
      return `
      <div class="col-md-6 col-lg-4">
        <div class="route-card">
          <div class="route-icon"><i class="fa-solid fa-bus"></i></div>
          <div class="route-name">${route.name}</div>
          <div class="route-meta">
            <span><i class="fa-regular fa-clock"></i> ${route.time}</span>
            <span><i class="fa-solid fa-van-shuttle"></i> ${route.vehicle}</span>
          </div>
          <div class="route-price">${route.price}</div>
          <div class="route-seats ${isFull ? 'full' : ''}">
            ${isFull ? '<i class="fa-solid fa-circle-xmark"></i> Bus Full - No Seats Available' : `<i class="fa-solid fa-chair"></i> ${remainingSeats} seats available`}
          </div>
          <button class="btn-book-route" onclick="bookFixedRoute('${route.id}')" ${isFull ? 'disabled' : ''}>
            ${isFull ? 'Bus Full' : 'Book Now'}
          </button>
        </div>
      </div>
    `}).join('');
  }

  function renderAvailableTrips() {
    const container = document.getElementById('availableTripsContainer');
    if (!container) return;

    container.innerHTML = FIXED_ROUTES.map(route => {
      const isFull = SeatSystem.isFull(route.id);
      const remainingSeats = SeatSystem.getSeats(route.id);
      return `
      <div class="rama-trip-pro" data-trip='{"route":"${route.name}","time":"${route.time}","price":"${route.price}","vehicle":"${route.vehicle}"}' data-route-id="${route.id}">
        <div class="rama-trip-left">
          <div class="rama-icon-box"><i class="fa-solid fa-bus"></i></div>
          <div>
            <strong>${route.time}</strong>
            <div class="text-muted small">${route.name}</div>
            <div class="seat-indicator ${isFull ? 'full' : ''}">
              <i class="fa-solid ${isFull ? 'fa-circle-xmark' : 'fa-chair'}"></i>
              ${isFull ? 'Bus Full' : remainingSeats + ' seats left'}
            </div>
          </div>
        </div>
        <div class="d-flex align-items-center gap-3">
          <span class="rama-price-pro">${route.price}</span>
          <button class="rama-book-btn bookBtn" ${isFull ? 'disabled' : ''}>
            ${isFull ? 'Full' : 'Book'}
          </button>
        </div>
      </div>
    `}).join('');
  }

  // FIXED: Fixed route booking with auth check, seat capacity, and proper ID tracking
  window.bookFixedRoute = function(routeId) {
    if (!requireAuth('booking.html')) return;

    // Check seat availability
    if (SeatSystem.isFull(routeId)) {
      showToast('This trip is fully booked. No seats available.', 'error');
      return;
    }

    const route = ALL_ROUTES.find(r => r.id === routeId);
    if (!route) return;

    const pendingTrip = {
      pendingId: 'PEND_' + Date.now(),
      route: route.name,
      price: route.price,
      time: route.time,
      date: new Date().toLocaleDateString(),
      source: 'fixed_route',
      routeId: route.id
    };
    Booking.setPendingTrip(pendingTrip);
    showToast('Route selected! Redirecting to booking...', 'success');
    setTimeout(() => window.location.href = 'booking.html', 800);
  };

  window.viewBookingDetails = function(bookingId) { Booking.setSelectedBookingId(bookingId); window.location.href = 'Account.html'; };
  window.openTicket = function(bookingId) { Booking.setSelectedBookingId(bookingId); window.location.href = 'ticket.html?id=' + encodeURIComponent(bookingId); };

  function initRatingPage() {
    const form = document.getElementById('ratingForm');
    const container = document.getElementById('ratingsList');
    const tripSelect = document.getElementById('ratingTrip');
    if (tripSelect) {
      const bookings = Booking.getMyBookings();
      const rateable = bookings.filter(b => b.trip?.route && b.status !== 'Cancelled');
      if (rateable.length === 0) {
        tripSelect.innerHTML = '<option value="" disabled selected>No booked trips yet</option>';
      } else {
        const myRatings = Rating.getMyRatings();
        tripSelect.innerHTML = '<option value="" disabled selected>Select a trip</option>' +
          rateable.map(b => {
            const already = myRatings.some(r => r.bookingId === b.id || r.trip === b.trip.route);
            return `<option value="${b.trip.route}" ${already ? 'disabled' : ''}>${b.trip.route}${already ? ' (Already reviewed)' : ''}</option>`;
          }).join('');
      }
    }
    renderRatingsList();
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const trip = document.getElementById('ratingTrip')?.value;
        const stars = document.querySelector('input[name="rating"]:checked')?.value;
        const comment = document.getElementById('ratingComment')?.value.trim();
        if (!trip) { showAlert('Please select a trip.', 'danger', form); return; }
        if (!stars) { showAlert('Please select a star rating.', 'danger', form); return; }
        if (!Validator.required(comment)) { showAlert('Please write a comment.', 'danger', form); return; }
        const existing = Rating.getMyRatings().find(r => r.trip === trip);
        if (existing) { showAlert('You already reviewed this trip.', 'warning', form); return; }
        const matchedBooking = Booking.getMyBookings().find(b => b.trip?.route === trip && b.status !== 'Cancelled');
        Rating.create({ trip, bookingId: matchedBooking?.id || null, stars: parseInt(stars), comment });
        Rewards.awardRating();
        Notifications.add(`Thanks for rating ${trip}. You earned 5 points.`, 'success');
        showToast('Rating submitted successfully!', 'success');
        form.reset();
        renderRatingsList();
      });
    }
  }

  function renderRatingsList() {
    const container = document.getElementById('ratingsList');
    if (!container) return;
    const ratings = Rating.getMyRatings();
    if (ratings.length === 0) {
      container.innerHTML = `<div class="rating-empty"><i class="bi bi-star fs-1"></i><p class="mt-3">No ratings yet. Your reviews will appear here.</p></div>`;
      return;
    }
    container.innerHTML = ratings.slice().reverse().map(r => {
      const stars = '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars);
      const date = new Date(r.createdAt).toLocaleDateString();
      return `
        <div class="rating-item">
          <div class="d-flex justify-content-between align-items-start">
            <div><div class="rating-trip">${r.trip}</div><div class="rating-stars">${stars}</div></div>
            <div class="rating-date">${date}</div>
          </div>
          <div class="rating-comment">"${r.comment}"</div>
          <div class="text-muted small mt-2">— ${r.userName}</div>
        </div>`;
    }).join('');
  }

  function initProfilePage(){
    const user=Auth.getCurrentUser();
    if (user?.type === 'driver') { window.location.href = 'driver-profile.html'; return; }
    if (user?.type === 'admin') { window.location.href = 'admin-dashboard.html'; return; }
    if(!user){showToast('Please log in to view your profile.','error');window.location.href='sign-in.html';return;}
    const nameEl=document.getElementById('profileName'), emailEl=document.getElementById('profileEmail'), uniEl=document.getElementById('profileUniversity'), typeEl=document.getElementById('profileType'), avatar=document.getElementById('profileAvatar');
    if(nameEl)nameEl.textContent=user.fullName||user.name||'User'; if(emailEl)emailEl.textContent=user.email||'N/A'; if(uniEl)uniEl.textContent=user.university||'N/A';
    if(typeEl){typeEl.textContent=(user.type||'student').replace(/^./,c=>c.toUpperCase());typeEl.className='profile-badge '+(user.type||'student');}
    if(avatar){if(user.photo)avatar.innerHTML=`<img src="${user.photo}" alt="Profile photo" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;else avatar.textContent=(user.fullName||'User').split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase();}
    const vals={detailName:user.fullName||user.name||'--',detailEmail:user.email||'--',detailPhone:user.phone||'--',detailUniversity:user.university||'--',detailType:user.type||'student',detailMemberSince:user.createdAt?new Date(user.createdAt).toLocaleDateString():'--'};
    Object.entries(vals).forEach(([id,v])=>{const e=document.getElementById(id);if(e)e.textContent=v;});
    const bookings=Booking.getMyBookings(), active=bookings.filter(b=>b.status==='Confirmed');
    document.getElementById('rewardPoints')?.replaceChildren(document.createTextNode(Rewards.get().points));
    document.getElementById('totalBookings')?.replaceChildren(document.createTextNode(bookings.length)); document.getElementById('upcomingTrips')?.replaceChildren(document.createTextNode(active.length)); document.getElementById('completedTrips')?.replaceChildren(document.createTextNode(bookings.filter(b=>b.status==='Completed').length));
    const history=document.getElementById('bookingHistory');
    if(history)history.innerHTML=bookings.length?bookings.slice().reverse().map(b=>`<div class="profile-detail-row"><div><div class="fw-medium">${b.trip?.route||'N/A'}</div><div class="text-muted small">${new Date(b.createdAt).toLocaleDateString()} &bull; ${b.trip?.time||'N/A'}</div></div><div class="text-end"><div class="fw-bold" style="color:var(--brand-primary)">${b.totalPrice||'N/A'}</div><span class="status-badge ${b.status==='Cancelled'?'status-cancelled':'status-confirmed'}">${b.status}</span></div></div>`).join(''):'<p class="text-muted text-center py-4">No bookings yet. <a href="index.html">Book your first trip</a></p>';
    const upcoming=document.getElementById('upcomingTripsList');
    if(upcoming)upcoming.innerHTML=active.length?active.slice().reverse().map(b=>`<div class="profile-detail-row"><div><div class="fw-medium">${b.trip?.route||'N/A'}</div><div class="text-muted small">${b.trip?.time||'N/A'} &bull; ${b.trip?.date||'N/A'}</div></div><div class="text-end"><div class="fw-bold" style="color:var(--brand-primary)">${b.totalPrice||'N/A'}</div><button class="btn btn-sm btn-outline-danger rounded-pill mt-2" onclick="cancelBooking('${b.id}')">Cancel</button></div></div>`).join(''):'<p class="text-muted text-center py-4">No upcoming trips. <a href="index.html">Book a trip</a></p>';
    const input=document.getElementById('profilePhotoInput'), photoBtn=document.getElementById('changePhotoBtn');
    if(photoBtn&&input)photoBtn.onclick=()=>input.click();
    if(input)input.onchange=()=>{const f=input.files?.[0];if(!f)return;if(f.size>2*1024*1024)return showToast('Please choose an image smaller than 2 MB.','error');const r=new FileReader();r.onload=()=>{Auth.updateCurrentUser({photo:r.result});initProfilePage();showToast('Profile photo updated.','success');};r.readAsDataURL(f);};
    const edit=document.getElementById('editProfileBtn');
    if(edit)edit.onclick=()=>{const name=prompt('Full name:',user.fullName||'');if(name===null)return;const phone=prompt('Phone:',user.phone||'');if(phone===null)return;const uni=prompt('University:',user.university||'');if(uni===null)return;Auth.updateCurrentUser({fullName:name.trim()||user.fullName,phone:phone.trim()||user.phone,university:uni.trim()||user.university});initProfilePage();showToast('Profile updated.','success');};
  }

  window.selectPayment = function(card) {
    document.querySelectorAll('.payment-card, .vodafone-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
  };

  window.confirmRide=function(){
    if(!requirePassengerPage('booking.html')) return;
    const pending=Booking.getPendingTrip(); if(!pending)return showToast('No trip selected.','error');
    const method=document.querySelector('input[name="payment"]:checked')?.value||'cash';
    const total=document.getElementById('finalPrice')?.textContent||pending.price||'0 EGP';
    if(method==='vodafone'){Storage.set('rama_pending_payment',{trip:pending,totalPrice:total,paymentMethod:'Vodafone Cash'});window.location.href='vodafone-payment.html';return;}
    if(pending.routeId&&SeatSystem.isFull(pending.routeId))return showToast('This trip is fully booked.','error');
    if(pending.routeId&&!SeatSystem.bookSeat(pending.routeId).success)return showToast('This trip is fully booked.','error');
    Booking.create({trip:pending,totalPrice:total,paymentMethod:'Cash'}); Booking.clearPendingTrip();
    const btn=document.querySelector('.confirm-btn'),card=document.getElementById('confirmCard');if(btn)btn.style.display='none';if(card)card.classList.add('show');showToast('Booking confirmed!','success');
  };
  window.cancelBooking=function(id){if(!confirm('Are you sure you want to cancel this trip?'))return;const r=Booking.cancel(id);if(!r.success)return showToast(r.message,'error');showToast('Trip cancelled successfully.','success');if(location.pathname.includes('profile'))initProfilePage();else PageInit.myBookings();};
  function initVodafonePaymentPage(){
    if(!Auth.isLoggedIn()){window.location.href='sign-in.html';return;}
    const data=Storage.get('rama_pending_payment'); if(!data){showToast('No pending Vodafone Cash payment.','error');setTimeout(()=>window.location.href='index.html',800);return;}
    const amount=document.getElementById('vodafoneAmount'),route=document.getElementById('vodafoneRoute');if(amount)amount.textContent=data.totalPrice||'0 EGP';if(route)route.textContent=data.trip?.route||'Selected trip';
    const form=document.getElementById('vodafonePaymentForm');
    if(form)form.addEventListener('submit',e=>{e.preventDefault();const phone=document.getElementById('vodafonePhone')?.value.trim(),ref=document.getElementById('vodafoneReference')?.value.trim();if(!/^01[0-9]{9}$/.test(phone))return showAlert('Enter a valid Egyptian Vodafone number.','danger',form);if(!ref)return showAlert('Enter the payment reference.','danger',form);if(data.trip?.routeId&&SeatSystem.isFull(data.trip.routeId))return showAlert('This trip is fully booked.','danger',form);if(data.trip?.routeId&&!SeatSystem.bookSeat(data.trip.routeId).success)return showAlert('This trip is fully booked.','danger',form);Booking.create({trip:data.trip,totalPrice:data.totalPrice,paymentMethod:'Vodafone Cash',paymentReference:ref,paymentPhone:phone,paymentStatus:'Paid'});Storage.remove('rama_pending_payment');Booking.clearPendingTrip();showToast('Payment recorded successfully.','success');setTimeout(()=>window.location.href='my-bookings.html',700);});
  }

  function initDashboardPage(){
    if(!requireAuth('dashboard.html')) return;
    const user=Auth.getCurrentUser(), bookings=Booking.getMyBookings();
    const active=bookings.filter(b=>b.status==='Confirmed');
    const completed=bookings.filter(b=>TripStatus.get(b)==='Completed').length;
    document.getElementById('dashName')?.replaceChildren(document.createTextNode(user.fullName||user.name||'User'));
    document.getElementById('dashBookings')?.replaceChildren(document.createTextNode(bookings.length));
    document.getElementById('dashUpcoming')?.replaceChildren(document.createTextNode(active.length));
    document.getElementById('dashCompleted')?.replaceChildren(document.createTextNode(completed));
    document.getElementById('dashPoints')?.replaceChildren(document.createTextNode(Rewards.get().points));
    const n=Notifications.getMine(); const list=document.getElementById('notificationsList');
    if(list) list.innerHTML=n.length?n.slice(0,8).map(x=>`<div class="notification-item ${x.read?'':'unread'}" data-id="${x.id}"><i class="bi bi-${x.type==='success'?'check-circle':x.type==='warning'?'exclamation-triangle':'bell'}"></i><div><div>${x.message}</div><small>${new Date(x.createdAt).toLocaleString()}</small></div></div>`).join(''):'<p class="text-muted">No notifications yet.</p>';
    list?.querySelectorAll('.notification-item').forEach(el=>el.onclick=()=>{Notifications.markRead(el.dataset.id);el.classList.remove('unread');});
    const upcoming=document.getElementById('dashboardUpcomingList');
    if(upcoming) upcoming.innerHTML=active.length?active.slice(0,3).map(b=>`<div class="border rounded-4 p-3 mb-2"><div class="d-flex justify-content-between"><strong>${b.trip?.route||'Trip'}</strong><span class="badge text-bg-light">${TripStatus.get(b)}</span></div><small class="text-muted">${b.trip?.time||''} · ${b.trip?.date||'Today'}</small><div class="mt-2"><button class="btn btn-sm btn-outline-danger rounded-pill" onclick="cancelBooking('${b.id}')">Cancel</button></div></div>`).join(''):'<p class="text-muted">No upcoming trips.</p>';
  }

  function initDriverProfilePage(){
    const user=Auth.getCurrentUser();
    if(!user || user.type!=='driver'){window.location.href='sign-in.html';return;}
    const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value||'--';};
    set('driverProfileName',user.fullName||user.name); set('driverProfileName2',user.fullName||user.name);
    set('driverProfileEmail',user.email);
    set('driverProfilePhone',user.phone);
    set('driverProfileType','Driver');
    set('driverProfileMemberSince',user.createdAt?new Date(user.createdAt).toLocaleDateString():'--');
    const avatar=document.getElementById('driverProfileAvatar');
    if(avatar){
      if(user.photo) avatar.innerHTML=`<img src="${user.photo}" alt="Driver profile photo" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`;
      else avatar.textContent=(user.fullName||'Driver').split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase();
    }
    const input=document.getElementById('driverProfilePhotoInput');
    document.getElementById('driverChangePhotoBtn')?.addEventListener('click',()=>input?.click());
    input?.addEventListener('change',()=>{
      const f=input.files?.[0]; if(!f)return;
      if(f.size>2*1024*1024)return showToast('Please choose an image smaller than 2 MB.','error');
      const r=new FileReader();
      r.onload=()=>{Auth.updateCurrentUser({photo:r.result});initDriverProfilePage();showToast('Profile photo updated.','success');};
      r.readAsDataURL(f);
    });
  }

  function initDriverDashboard(){
    const user=Auth.getCurrentUser();
    if(!user){window.location.href='sign-in.html';return;}
    if(!['driver','public_user','admin'].includes(user.type)){
      showToast('Driver access is available for staff accounts only.','error');
      setTimeout(()=>window.location.href='dashboard.html',800); return;
    }
    const bookings=Booking.getAll().filter(b=>b.status==='Confirmed');
    document.getElementById('driverTrips')?.replaceChildren(document.createTextNode(new Set(bookings.map(b=>b.trip?.route)).size));
    document.getElementById('driverPassengers')?.replaceChildren(document.createTextNode(bookings.length));
    const container=document.getElementById('driverBookings');
    if(container) container.innerHTML=bookings.length?bookings.map(b=>`<tr><td><code>${b.id}</code></td><td>${b.userName||b.userEmail}</td><td>${b.trip?.route||'N/A'}</td><td>${b.trip?.time||'N/A'}</td><td><span class="badge text-bg-success">${TripStatus.get(b)}</span></td><td class="d-flex gap-2"><button class="btn btn-sm btn-outline-primary" onclick="driverStart('${b.id}')">Start</button><button class="btn btn-sm btn-outline-success" onclick="driverComplete('${b.id}')">End</button><button class="btn btn-sm btn-outline-secondary" onclick="verifyTicket('${b.id}')">QR</button></td></tr>`).join(''):'<tr><td colspan="6" class="text-center text-muted py-4">No active passengers.</td></tr>';
    const passengerList=document.getElementById('driverPassengerList');
    if(passengerList) passengerList.innerHTML=bookings.length?bookings.map(b=>`<div class="border rounded-4 p-3 mb-2 d-flex justify-content-between"><div><strong>${b.userName||b.userEmail}</strong><div class="small text-muted">${b.trip?.route||'N/A'} · ${b.trip?.time||''}</div></div><span class="badge text-bg-light">Seat ${b.seat||'Assigned'}</span></div>`).join(''):'<p class="text-muted">No passengers.</p>';
  }
  window.driverStart=function(id){const all=Booking.getAll();const b=all.find(x=>x.id===id);if(!b)return;b.status='Boarding';b.tripStatus='Boarding';b.startedAt=new Date().toISOString();Storage.set(Booking.BOOKINGS_KEY,all);Notifications.add(`Your trip ${b.trip?.route||''} is now boarding.`,'info',b.userEmail);showToast('Trip started / boarding.','success');initDriverDashboard();};
  window.driverComplete=function(id){const all=Booking.getAll();const b=all.find(x=>x.id===id);if(!b)return;b.status='Completed';b.tripStatus='Completed';b.completedAt=new Date().toISOString();Storage.set(Booking.BOOKINGS_KEY,all);Notifications.add(`Your trip ${b.trip?.route||''} has been completed.`,'success',b.userEmail);showToast('Trip marked as completed.','success');initDriverDashboard();};
  window.verifyTicket=function(id){
    const b=Booking.getById(id);
    if(!b)return;
    const passenger=Auth.getAllUsers().find(u=>u.email===b.userEmail);
    alert(`QR/Ticket verified
Booking: ${b.id}
Passenger: ${b.userName||passenger?.fullName||b.userEmail}
Email: ${b.userEmail||passenger?.email||'N/A'}
Phone: ${b.userPhone||passenger?.phone||'N/A'}
University: ${b.userUniversity||passenger?.university||'N/A'}
Account Type: ${b.userType||passenger?.type||'student'}
Trip: ${b.trip?.route||'N/A'}`);
};

  function initTicketPage(){
    if(!requireAuth('ticket.html')) return;
    const id=new URLSearchParams(location.search).get('id') || Booking.getSelectedBookingId();
    const b=Booking.getById(id), user=Auth.getCurrentUser();
    if(!b || b.userEmail!==user.email){showToast('Ticket not found.','error');setTimeout(()=>location.href='my-bookings.html',700);return;}
    const set=(id,v)=>document.getElementById(id)?.replaceChildren(document.createTextNode(v));
    set('ticketId',b.id); set('ticketPassenger',b.userName||user.fullName||user.email); set('ticketEmail',b.userEmail); set('ticketTrip',b.trip?.route||'N/A'); set('ticketTime',b.trip?.time||'N/A'); set('ticketDate',b.trip?.date||new Date(b.createdAt).toLocaleDateString()); set('ticketPrice',b.totalPrice||'0 EGP'); set('ticketStatus',b.status); set('ticketPayment',b.paymentMethod||'Cash');
    const qr=document.getElementById('ticketQr'); if(qr && window.QRCode){qr.innerHTML='';new QRCode(qr,{text:JSON.stringify({
        bookingId:b.id,
        passenger:{
          name:b.userName || b.user?.fullName || user?.fullName || 'N/A',
          email:b.userEmail || user?.email || 'N/A',
          phone:b.userPhone || user?.phone || 'N/A',
          university:b.userUniversity || user?.university || 'N/A',
          accountType:b.userType || user?.type || 'student'
        },
        trip:{route:b.trip?.route || 'N/A', time:b.trip?.time || 'N/A', date:b.trip?.date || 'N/A'},
        status:b.status
      }),width:150,height:150});}
  }

  function initAdminPage(){
    const user=Auth.getCurrentUser();
    if(!user || user.type!=='admin'){showToast('Admin access required.','error');setTimeout(()=>location.href='sign-in.html',700);return;}
    const users=Auth.getAllUsers(), bookings=Booking.getAll(), ratings=Rating.getAll();
    const confirmed=bookings.filter(b=>b.status==='Confirmed').length, cancelled=bookings.filter(b=>b.status==='Cancelled').length, completed=bookings.filter(b=>b.status==='Completed').length;
    const revenue=bookings.filter(b=>b.status!=='Cancelled').reduce((sum,b)=>sum+(parseFloat(String(b.totalPrice||0).replace(/[^0-9.]/g,''))||0),0);
    const avg=ratings.length?(ratings.reduce((s,r)=>s+Number(r.stars||0),0)/ratings.length).toFixed(1):'0.0';
    const set=(id,v)=>document.getElementById(id)?.replaceChildren(document.createTextNode(String(v)));
    set('adminUsers',users.length);set('adminBookings',bookings.length);set('adminActive',confirmed);set('adminCancelled',cancelled);set('adminCompleted',completed);set('adminRevenue',revenue.toFixed(2)+' EGP');set('adminRating',avg);
    const table=document.getElementById('adminBookingsTable');
    if(table)table.innerHTML=bookings.slice().reverse().map(b=>`<tr><td>${b.id}</td><td>${b.userName||b.userEmail}</td><td>${b.trip?.route||'N/A'}</td><td>${b.paymentMethod||'Cash'}</td><td>${b.totalPrice||'0 EGP'}</td><td><span class="badge ${b.status==='Cancelled'?'text-bg-danger':b.status==='Completed'?'text-bg-secondary':'text-bg-success'}">${b.status}</span></td></tr>`).join('')||'<tr><td colspan="6" class="text-center text-muted">No bookings yet.</td></tr>';
    const usersTable=document.getElementById('adminUsersTable');
    if(usersTable)usersTable.innerHTML=users.map(u=>`<tr><td>${u.fullName||u.name||'User'}</td><td>${u.email}</td><td>${u.type||'student'}</td><td>${u.university||'-'}</td></tr>`).join('')||'<tr><td colspan="4">No users.</td></tr>';
    renderAnalytics(bookings,ratings);
  }
  function renderAnalytics(bookings,ratings){
    const routes={}; bookings.forEach(b=>{const r=b.trip?.route||'Unknown';routes[r]=(routes[r]||0)+1;});
    const routeLabels=Object.keys(routes), routeValues=Object.values(routes);
    const ctx=document.getElementById('routesChart');
    if(ctx && window.Chart){if(window._ramaRouteChart)window._ramaRouteChart.destroy();window._ramaRouteChart=new Chart(ctx,{type:'bar',data:{labels:routeLabels,datasets:[{label:'Bookings',data:routeValues}]},options:{responsive:true,plugins:{legend:{display:false}}}});}
    const ratingCtx=document.getElementById('ratingChart');
    if(ratingCtx && window.Chart){if(window._ramaRatingChart)window._ramaRatingChart.destroy();const counts=[1,2,3,4,5].map(n=>ratings.filter(r=>Number(r.stars)===n).length);window._ramaRatingChart=new Chart(ratingCtx,{type:'bar',data:{labels:['1★','2★','3★','4★','5★'],datasets:[{label:'Reviews',data:counts}]},options:{responsive:true,plugins:{legend:{display:false}}}});}
  }
  window.changePassword=function(){
    const u=Auth.getCurrentUser(); if(!u)return;
    const oldPw=prompt('Current password:'); if(oldPw===null)return;
    if(oldPw!==u.password)return showToast('Current password is incorrect.','error');
    const next=prompt('New password (at least 6 characters):'); if(next===null)return;
    if(!Validator.password(next))return showToast('Password must be at least 6 characters.','error');
    Auth.updateCurrentUser({password:next}); showToast('Password updated successfully.','success');
  };

  window.logout = function() { Auth.logout(); };
  window.showAlert = showAlert;
  window.showToast = showToast;
  window.requireAuth = requireAuth;
  window.SeatSystem = SeatSystem;
  window.Storage = Storage;
  window.ALL_ROUTES = ALL_ROUTES;
  window.Rewards = Rewards;
  window.Notifications = Notifications;
  window.TripStatus = TripStatus;

  document.addEventListener('DOMContentLoaded', () => {
    Auth.init();
    SeatSystem.init();
    const path = window.location.pathname;
    const page = path.split('/').pop() || 'index.html';
    if (!protectRolePages(page)) return;
    if (page.includes('index') || page === '' || page === 'trips') PageInit.index();
    if (page.includes('dashboard.html')) PageInit.dashboard();
    if (page.includes('driver-dashboard')) PageInit.driverDashboard();
    if (page.includes('driver-profile')) initDriverProfilePage();
    if (page.includes('login.html') && !page.includes('login3')) PageInit.login();
    if (page.includes('sign-in')) PageInit.signin();
    if (page.includes('login3')) PageInit.login3();
    if (page.includes('login4')) PageInit.login4();
    if (page.includes('category')) PageInit.category();
    if (page.includes('cheak')) PageInit.cheak();
    if (page.includes('booking.html') && !page.includes('finally')) PageInit.booking();
    if (page.includes('finally')) PageInit.finallyBooking();
    if (page.includes('Account')) PageInit.account();
    if (page.includes('my-bookings')) PageInit.myBookings();
    if (page.includes('investors') && !page.includes('Copy')) PageInit.investors();
    if (page.includes('rating')) PageInit.rating();
    if (page.includes('profile')) PageInit.profile();
    if (page.includes('ticket.html')) PageInit.ticket();
    if (page.includes('admin-dashboard')) PageInit.admin();
    if (page.includes('vodafone-payment')) initVodafonePaymentPage();
    document.querySelectorAll('#year').forEach(el => { el.textContent = new Date().getFullYear(); });
  });

  window.RAMA = { Auth, Booking, Rating, Storage, Validator, PageInit, FIXED_ROUTES, SeatSystem, ALL_ROUTES };
})();


// ===== RAMA INVESTORS SYSTEM =====

let buses = JSON.parse(localStorage.getItem("buses")) || [];
let currentPhone = "";

// ===== STATIC BUSES =====
const staticBuses = [
  {
    name: "Toyota Hiace",
    price: "EGP 8500",
    phone: "01012345678",
    img: "https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=400"
  },
  {
    name: "Hyundai H1",
    price: "EGP 7200",
    phone: "01098765432",
    img: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=400"
  },
  {
    name: "Mercedes Sprinter",
    price: "EGP 12000",
    phone: "01111222333",
    img: "https://images.unsplash.com/photo-1570125909517-8cb8f6a545fd?w=400"
  }
];

// ===== RENDER STATIC CARDS =====
function renderStatic() {
  const container = document.getElementById("staticCards");
  if (!container) return;

  container.innerHTML = staticBuses.map(bus => `
    <div class="col-md-4">
      <div class="card p-3 text-center">
        <img src="${bus.img}" style="height:160px;width:100%;object-fit:cover;border-radius:10px;">
        <h5 class="mt-2">${bus.name}</h5>
        <p class="text-success">${bus.price}</p>

        <button class="btn btn-outline-success"
          onclick="openModal('${bus.name}','${bus.price}','${bus.phone}')">
          Show Contact
        </button>
      </div>
    </div>
  `).join("");
}

// ===== RENDER USER ADDED BUSES =====
function renderBuses() {
  const container = document.getElementById("carGrid");
  if (!container) return;

  container.innerHTML = buses.map((bus, i) => `
    <div class="col-md-4">
      <div class="card p-3 text-center">

        <img src="${bus.img}" style="height:160px;width:100%;object-fit:cover;border-radius:10px;">

        <h5 class="mt-2">${bus.name}</h5>
        <p class="text-success">${bus.price}</p>

        <button class="btn btn-outline-success"
          onclick="openModal('${bus.name}','${bus.price}','${bus.phone}')">
          Show Contact
        </button>

        <button class="btn btn-danger btn-sm mt-2"
          onclick="deleteBus(${i})">
          Delete
        </button>

      </div>
    </div>
  `).join("");
}

// ===== ADD BUS =====
function addBus() {
  const name = document.getElementById("busName")?.value;
  const price = document.getElementById("busPrice")?.value;
  const phone = document.getElementById("busPhone")?.value;
  const img = document.getElementById("busImg")?.value;

  if (!name || !price || !phone || !img) return;

  buses.push({ name, price, phone, img });

  localStorage.setItem("buses", JSON.stringify(buses));

  renderBuses();

  document.getElementById("busName").value = "";
  document.getElementById("busPrice").value = "";
  document.getElementById("busPhone").value = "";
  document.getElementById("busImg").value = "";
}

// ===== DELETE BUS (ONLY USER ADDED) =====
function deleteBus(index) {
  buses.splice(index, 1);
  localStorage.setItem("buses", JSON.stringify(buses));
  renderBuses();
}

// ===== OPEN MODAL =====
function openModal(name, price, phone) {
  const nameEl = document.getElementById("modalName");
  const priceEl = document.getElementById("modalPrice");
  const phoneEl = document.getElementById("modalPhone");

  if (nameEl) nameEl.innerText = name;
  if (priceEl) priceEl.innerText = price;

  currentPhone = phone;

  if (phoneEl) {
    phoneEl.style.display = "none";
    phoneEl.innerText = "";
  }

  const modal = document.getElementById("phoneModal");
  if (modal) new bootstrap.Modal(modal).show();
}

// ===== SHOW PHONE IN MODAL =====
function showPhone() {
  const phoneEl = document.getElementById("modalPhone");
  if (!phoneEl) return;

  phoneEl.innerText = currentPhone;
  phoneEl.style.display = "block";
}

// ===== INIT =====
document.addEventListener("DOMContentLoaded", () => {
  renderStatic();
  renderBuses();

  const year = document.getElementById("year");
  if (year) year.innerText = new Date().getFullYear();
});