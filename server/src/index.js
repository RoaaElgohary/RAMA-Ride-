import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../.env') });
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import pool from './db.js';

const app = express();
const PORT = process.env.PORT || 5000;
const SECRET = process.env.JWT_SECRET || '';
if (SECRET.length < 32) {
  throw new Error('JWT_SECRET is missing or too short. Set a random secret of at least 32 characters in server/.env.');
}
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '20mb' }));

const publicUser = user => ({ id:user.id, fullName:user.full_name, email:user.email, phone:user.phone || '', university:user.university || '', role:user.role, userType:user.user_type, investorType:user.investor_type || null, investorStatus:user.investor_status || 'pending', financialAccess:Boolean(user.financial_access), photo:user.photo || null, points:Number(user.points || 0), createdAt:user.created_at });
const tokenFor = user => jwt.sign({ id: user.id, role: user.role }, SECRET, { expiresIn: '7d' });
const auth = async (req, res, next) => {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    req.claims = jwt.verify(token, SECRET);
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.claims.id]);
    if (!rows.length) return res.status(401).json({ message: 'Account not found.' });
    req.user = rows[0];
    const configuredAdminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    if (req.user.role === 'admin' && (!configuredAdminEmail || String(req.user.email || '').toLowerCase() !== configuredAdminEmail)) {
      return res.status(403).json({ message: 'This administrator account is not configured for this installation.' });
    }
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') return res.status(401).json({ message: 'Please sign in to continue.' });
    next(error);
  }
};
const allow = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'You do not have permission to access this resource.' });
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

async function verifyRegistrationSchema() {
  try {
  const requiredTables = ['investor_profiles','investor_vehicles','driver_profiles','driver_vehicles','driver_vehicle_subscriptions','driver_earnings','driver_support_reports','driver_admin_messages'];
  const [rows] = await pool.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN (${requiredTables.map(() => '?').join(',')})`,
    requiredTables
  );
  const present = new Set(rows.map(row => row.TABLE_NAME || row.table_name));
  const missing = requiredTables.filter(name => !present.has(name));
  if (missing.length) {
    console.warn(`Registration database setup is incomplete. Missing tables: ${missing.join(', ')}. Run server/sql/migrations/2026_12_22_registration_schema_fixes.sql in phpMyAdmin.`);
  } else {
    console.log('Investor and Driver registration tables verified.');
  }
  } catch (error) {
    console.warn('Could not verify registration schema at startup:', error.message);
  }
}

async function seed() {
  // Create an initial admin only when credentials are explicitly configured in server/.env.
  const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (!adminEmail || adminPassword.length < 12) {
    console.warn('Admin account was not seeded. Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters in server/.env.');
  }
  if (adminEmail && adminPassword.length >= 12) {
    const [found] = await pool.query('SELECT id, role FROM users WHERE email = ?', [adminEmail]);
    const hash = await bcrypt.hash(adminPassword, 12);
    if (!found.length) {
      await pool.query("INSERT INTO users (id,full_name,email,password_hash,role,user_type,points) VALUES (?,?,?,?,'admin','public_user',0)", [randomUUID(),'RAMA Admin',adminEmail,hash]);
      console.log(`Administrator account created for ${adminEmail}.`);
    } else if (found[0].role === 'admin') {
      // Keep the configured credentials usable if the admin password is changed in server/.env.
      await pool.query("UPDATE users SET full_name='RAMA Admin', password_hash=? WHERE id=? AND role='admin'", [hash, found[0].id]);
      console.log(`Administrator account verified for ${adminEmail}.`);
    } else {
      throw new Error(`ADMIN_EMAIL ${adminEmail} is already used by a non-admin account. Set a different dedicated ADMIN_EMAIL in server/.env.`);
    }
  }
  const drivers = [
    ['DRV-RAMA-01','Ahmed Hassan','01000000001',null],
    ['DRV-RAMA-02','Mohamed Ali','01000000002',null],
    ['DRV-RAMA-03','Mahmoud Samir','01000000003',null]
  ];
  for (const d of drivers) await pool.query('INSERT INTO drivers (id,full_name,phone,photo) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE full_name=VALUES(full_name),phone=VALUES(phone)', d);
  const routes = [
    ['R1','Farskor','Damietta','25 mins',15,'18 km',14,'07:30 AM','RAMA City Bus','د م ب','1234','DRV-RAMA-01'],
    ['R2','Damietta','Mansoura','55 mins',35,'55 km',14,'08:00 AM','RAMA Express','د م ب','2345','DRV-RAMA-02'],
    ['R3','Kafr Saad','Damietta','20 mins',12,'15 km',14,'09:00 AM','RAMA Mini Bus','د م ب','3456','DRV-RAMA-03'],
    ['R4','Ras El Bar','Damietta','35 mins',20,'28 km',14,'10:30 AM','RAMA City Bus','د م ب','4567','DRV-RAMA-01'],
    ['R5','Damietta','Cairo','2h 30m',120,'210 km',14,'06:00 AM','RAMA Express','د م ب','5678','DRV-RAMA-02'],
    ['R6','Damietta','New Damietta','15 mins',10,'12 km',14,'01:00 PM','RAMA Mini Bus','د م ب','6789','DRV-RAMA-03'],
    ['R7','Port Said','New Damietta','1h 15m',65,'95 km',14,'03:30 PM','RAMA City Bus','د م ب','7890','DRV-RAMA-01']
  ];
  for (const r of routes) await pool.query(`INSERT INTO trips (id,origin,destination,duration,price,distance,capacity,departure_time,bus_name,plate_letters,plate_numbers,driver_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE bus_name=VALUES(bus_name),plate_letters=VALUES(plate_letters),plate_numbers=VALUES(plate_numbers),driver_id=VALUES(driver_id)`, r);
  await pool.query("UPDATE trips SET university='Mansoura University', destination_category='University & City' WHERE id='R2' AND university IS NULL");
  await pool.query("UPDATE trips SET destination_category='Transport & Public Places' WHERE destination_category IS NULL");
  // The seven built-in demo routes must remain visible even in databases where an earlier test hid them.
  await pool.query("UPDATE trips SET is_public=1 WHERE id IN ('R1','R2','R3','R4','R5','R6','R7')");
}
app.get('/api/health', asyncRoute(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', service: 'RAMA Ride API', database: 'MySQL connected' });
}));


app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const { fullName, email, password, confirmPassword, phone = '', university = '', userType = 'student', investorType = null, investor = {} } = req.body || {};
  if (!fullName?.trim() || !email?.trim() || !password || password.length < 8) return res.status(400).json({ message: 'Enter your name, email and a password of at least 8 characters.' });
  if (password !== confirmPassword) return res.status(400).json({ message: 'Password and confirmation do not match.' });
  if (!['student', 'public_user', 'investor'].includes(userType)) return res.status(400).json({ message: 'Choose Student, Public User, or Investor.' });
  if (userType === 'student' && !university) return res.status(400).json({ message: 'Please choose your university.' });
  if (userType === 'investor' && !['money', 'bus'].includes(investorType)) return res.status(400).json({ message: 'Choose Financial Investor or Vehicle / Bus Owner Investor.' });

  if (userType === 'investor') {
    if (!String(investor.city || '').trim() || !String(investor.nationalId || '').trim() || !String(investor.cvFile || '').trim()) return res.status(400).json({ message: 'Investor city, national ID and CV upload are required.' });
    if (investorType === 'money') {
      const amount = Number(investor.investmentAmount), share = Number(investor.proposedProfitShare);
      if (!investor.companyName?.trim() || !investor.companyLocation?.trim() || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(share) || share < 0 || share > 100 || !investor.investmentType || !investor.investmentDuration)
        return res.status(400).json({ message: 'Complete the financial investment details with a valid amount and profit share (0–100%).' });
    } else {
      const vehicles = Array.isArray(investor.vehicles) ? investor.vehicles : [];
      if (!vehicles.length || vehicles.some(v => !v.brand?.trim() || !v.model?.trim() || !v.vehicleType?.trim() || !Number.isInteger(Number(v.manufactureYear)) || !v.plateNumber?.trim() || !Number.isInteger(Number(v.seats)) || Number(v.seats) < 1 || !v.licenseStart || !v.licenseEnd || !v.photo || new Date(v.licenseEnd) < new Date(v.licenseStart)))
        return res.status(400).json({ message: 'Add complete vehicle details, a vehicle photo and valid license dates for every vehicle.' });
    }
  }

  const normalized = email.trim().toLowerCase();
  const reservedAdminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const reservedAdminPassword = String(process.env.ADMIN_PASSWORD || '');
  if (reservedAdminEmail && normalized === reservedAdminEmail) return res.status(409).json({ message: 'This email is reserved for the administrator account.' });
  if (reservedAdminPassword && password === reservedAdminPassword) return res.status(409).json({ message: 'Choose a different password. The administrator password is reserved for Admin only.' });
  const [existing] = await pool.query('SELECT id FROM users WHERE email = ? OR (? <> "" AND phone = ?)', [normalized, phone, phone]);
  if (existing.length) return res.status(409).json({ message: 'Email or phone is already registered.' });
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const id = randomUUID(), passwordHash = await bcrypt.hash(password, 12);
    const role = userType === 'investor' ? 'investor' : 'passenger';
    await conn.query('INSERT INTO users (id, full_name, email, phone, university, password_hash, role, user_type, investor_type, points) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)', [id, fullName.trim(), normalized, phone, userType === 'student' ? university : null, passwordHash, role, userType, userType === 'investor' ? investorType : null]);
    if (userType === 'investor') {
      await conn.query(`INSERT INTO investor_profiles (user_id,city,national_id,cv_file,company_name,company_location,investment_amount,proposed_profit_share,investment_type,investment_duration,investment_experience)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [id, investor.city.trim(), investor.nationalId.trim(), investor.cvFile || null,
        investorType === 'money' ? (investor.companyName || null) : null, investorType === 'money' ? (investor.companyLocation || null) : null,
        investorType === 'money' ? Number(investor.investmentAmount) : null, investorType === 'money' ? Number(investor.proposedProfitShare) : null,
        investorType === 'money' ? investor.investmentType : null, investorType === 'money' ? investor.investmentDuration : null, investor.investmentExperience || null]);
      if (investorType === 'bus') for (const v of investor.vehicles) {
        await conn.query(`INSERT INTO investor_vehicles (id,investor_user_id,brand,model,vehicle_type,manufacture_year,plate_number,seats,license_start,license_end,vehicle_photo)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [randomUUID(), id, v.brand.trim(), v.model.trim(), v.vehicleType.trim(), Number(v.manufactureYear), v.plateNumber.trim(), Number(v.seats), v.licenseStart, v.licenseEnd, v.photo || null]);
      }
    }
    const [rows] = await conn.query('SELECT * FROM users WHERE id = ?', [id]);
    await conn.commit();
    res.status(201).json({ token: tokenFor(rows[0]), user: publicUser(rows[0]) });
  } catch (error) { await conn.rollback(); throw error; }
  finally { conn.release(); }
}));


app.post('/api/admin/login', asyncRoute(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const configuredEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const configuredPassword = String(process.env.ADMIN_PASSWORD || '');
  if (!configuredEmail || configuredPassword.length < 12) {
    return res.status(503).json({ message: 'Administrator sign-in is not configured. Check server/.env.' });
  }
  if (email !== configuredEmail || password !== configuredPassword) {
    return res.status(401).json({ message: 'Administrator email or password is incorrect.' });
  }
  const [rows] = await pool.query("SELECT * FROM users WHERE email = ? AND role = 'admin'", [configuredEmail]);
  const admin = rows[0];
  if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
    return res.status(401).json({ message: 'Administrator account is not initialized. Restart the API after checking server/.env.' });
  }
  res.json({ token: tokenFor(admin), user: publicUser(admin) });
}));

app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const { email, password, accountType } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const configuredAdminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const configuredAdminPassword = String(process.env.ADMIN_PASSWORD || '');
  if (normalizedEmail && normalizedEmail === configuredAdminEmail) {
    return res.status(403).json({ message: 'This email is reserved for Admin. Use the dedicated Admin sign-in page.' });
  }
  if (configuredAdminPassword && String(password || '') === configuredAdminPassword) {
    return res.status(403).json({ message: 'The administrator password is reserved for the Admin account. Use your own account password.' });
  }
  if (accountType === 'admin') {
    return res.status(403).json({ message: 'Use the dedicated Admin sign-in page.' });
  }
  const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [normalizedEmail]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(String(password || ''), user.password_hash))) return res.status(401).json({ message: 'Email or password is incorrect.' });
  if (user.role === 'admin') {
    return res.status(403).json({ message: 'Use the dedicated Admin sign-in page.' });
  } else if (user.role === 'employee') {
    return res.status(403).json({ message: 'Employee accounts are no longer supported. Please contact RAMA Ride Admin.' });
  } else if (user.role === 'investor') {
    if (accountType !== 'investor') return res.status(403).json({ message: 'Choose the Investor account option.' });
  } else if (user.role === 'driver') {
    if (accountType !== 'driver') return res.status(403).json({ message: 'Choose the Driver account option.' });
  } else if (user.role === 'passenger') {
    if (accountType !== 'passenger' || !['student','public_user'].includes(user.user_type)) return res.status(403).json({ message: 'Choose the User account option.' });
  } else {
    return res.status(403).json({ message: 'This account type is not enabled in the current release.' });
  }
  res.json({ token: tokenFor(user), user: publicUser(user) });
}));

app.get('/api/auth/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));


// Investor profile reads are scoped to the signed-in investor; Admin can inspect an application by ID.
app.get('/api/investor/profile', auth, allow('investor'), asyncRoute(async (req,res) => {
  const [[profile]] = await pool.query('SELECT * FROM investor_profiles WHERE user_id=?', [req.user.id]);
  const [vehicles] = await pool.query('SELECT id,brand,model,vehicle_type vehicleType,manufacture_year manufactureYear,plate_number plateNumber,seats,license_start licenseStart,license_end licenseEnd,vehicle_photo photo FROM investor_vehicles WHERE investor_user_id=? ORDER BY created_at', [req.user.id]);
  res.json({ profile: profile || null, vehicles });
}));
app.get('/api/admin/investors/:id', auth, allow('admin'), asyncRoute(async (req,res) => {
  const [[account]] = await pool.query("SELECT id,full_name fullName,email,phone,investor_type investorType,investor_status investorStatus,financial_access financialAccess FROM users WHERE id=? AND role='investor'", [req.params.id]);
  if (!account) return res.status(404).json({ message:'Investor not found.' });
  const [[profile]] = await pool.query('SELECT * FROM investor_profiles WHERE user_id=?', [req.params.id]);
  const [vehicles] = await pool.query('SELECT id,brand,model,vehicle_type vehicleType,manufacture_year manufactureYear,plate_number plateNumber,seats,license_start licenseStart,license_end licenseEnd,vehicle_photo photo FROM investor_vehicles WHERE investor_user_id=? ORDER BY created_at', [req.params.id]);
  res.json({ account, profile: profile || null, vehicles });
}));

// Driver module routes — isolated from passenger, employee and investor workflows.
app.post('/api/driver/register', asyncRoute(async (req,res)=>{
 const b=req.body||{};
 const required=['fullName','email','phone','password','city','nationalId','address','licenseNumber','licenseImage','licenseExpiry'];
 if(required.some(k=>!String(b[k]||'').trim())) return res.status(400).json({message:'Complete all required driver and license fields.'});
 if(String(b.password).length<8 || b.password!==b.confirmPassword) return res.status(400).json({message:'Use a password of at least 8 characters and confirm it correctly.'});
 if(new Date(b.licenseExpiry)<new Date(new Date().toDateString())) return res.status(400).json({message:'The driver license must not be expired.'});
 if(b.hasVehicle==='yes' && ['busLicense','busType','plateLetters','plateNumbers','model','vehicleNumber','busPhoto'].some(k=>!String(b[k]||'').trim())) return res.status(400).json({message:'Complete all vehicle details and upload a bus photo.'});
 const email=String(b.email).trim().toLowerCase();
 const reservedAdminEmail=String(process.env.ADMIN_EMAIL||'').trim().toLowerCase();
 const reservedAdminPassword=String(process.env.ADMIN_PASSWORD||'');
 if(reservedAdminEmail && email===reservedAdminEmail) return res.status(409).json({message:'This email is reserved for the administrator account.'});
 if(reservedAdminPassword && String(b.password)===reservedAdminPassword) return res.status(409).json({message:'Choose a different password. The administrator password is reserved for Admin only.'});
 const [exists]=await pool.query('SELECT id FROM users WHERE email=? OR phone=?',[email,b.phone]);
 if(exists.length) return res.status(409).json({message:'This email or phone number is already registered.'});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const id=randomUUID(),hash=await bcrypt.hash(b.password,12);
  await conn.query("INSERT INTO users(id,full_name,email,phone,password_hash,role,user_type,points) VALUES(?,?,?,?,?,'driver','public_user',0)",[id,b.fullName.trim(),email,b.phone,hash]);
  await conn.query('INSERT INTO drivers(id,full_name,phone,photo) VALUES(?,?,?,NULL)',[id,b.fullName.trim(),b.phone]);
  await conn.query(`INSERT INTO driver_profiles(user_id,city,national_id,address,cv_file,license_number,license_image,license_expiry,experience_years,has_own_vehicle,bus_license,bus_type,plate_letters,plate_numbers,bus_model,vehicle_number,bus_photo)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,[id,b.city,b.nationalId,b.address,b.cv||null,b.licenseNumber,b.licenseImage,b.licenseExpiry,Number(b.experience||0),b.hasVehicle==='yes'?1:0,b.busLicense||null,b.busType||null,b.plateLetters||null,b.plateNumbers||null,b.model||null,b.vehicleNumber||null,b.busPhoto||null]);
  if(b.hasVehicle==='yes'){
   const vehicleId=randomUUID();
   await conn.query(`INSERT INTO driver_vehicles(id,name,vehicle_type,model,plate_letters,plate_numbers,capacity,city,monthly_price,yearly_price,status)
    VALUES(?,?,?,?,?,?,14,?,0,0,'unavailable')`,[vehicleId,`${b.busType} ${b.vehicleNumber}`,b.busType,b.model,b.plateLetters,b.plateNumbers,b.city]);
   await conn.query('INSERT INTO driver_vehicle_subscriptions(id,vehicle_id,driver_user_id,duration,starts_at,ends_at,amount,status) VALUES(?,?,?,\'yearly\',CURDATE(),DATE_ADD(CURDATE(),INTERVAL 100 YEAR),0,\'active\')',[randomUUID(),vehicleId,id]);
  }
  const [rows]=await conn.query('SELECT * FROM users WHERE id=?',[id]);
  await conn.commit();
  const user=publicUser(rows[0]);
  res.status(201).json({token:tokenFor(rows[0]),user:{...user,hasVehicle:b.hasVehicle==='yes'}});
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}));

app.get('/api/driver/overview',auth,allow('driver'),asyncRoute(async(req,res)=>{
 const id=req.user.id;
 const [[profile]]=await pool.query('SELECT * FROM driver_profiles WHERE user_id=?',[id]);
 let vehicle=null;
 if(profile?.has_own_vehicle) vehicle={name:`${profile.bus_type||'Bus'} ${profile.vehicle_number||''}`.trim(),type:profile.bus_type,model:profile.bus_model,plateLetters:profile.plate_letters,plateNumbers:profile.plate_numbers,status:profile.approval_status==='approved'?'Active':'Pending approval',subscription:'Owned vehicle'};
 else{
  const [[sub]]=await pool.query(`SELECT v.*,s.duration,s.ends_at FROM driver_vehicle_subscriptions s JOIN driver_vehicles v ON v.id=s.vehicle_id
   WHERE s.driver_user_id=? AND s.status='active' AND s.ends_at>=CURDATE() ORDER BY s.ends_at DESC LIMIT 1`,[id]);
  if(sub) vehicle={id:sub.id,name:sub.name,type:sub.vehicle_type,model:sub.model,plateLetters:sub.plate_letters,plateNumbers:sub.plate_numbers,status:'Active',subscription:sub.duration==='yearly'?'Yearly':'Monthly'};
 }
 const [tripRows]=await pool.query(`SELECT t.*, (SELECT COUNT(*) FROM bookings b WHERE b.trip_id=t.id AND b.status='Confirmed') passengers,
 (SELECT COUNT(*) FROM bookings b WHERE b.trip_id=t.id AND b.status='Confirmed') usedSeats
 FROM trips t WHERE t.driver_id=? ORDER BY t.trip_date,t.departure_time`,[id]);
 const trips=[];
 for(const t of tripRows){
  const [manifest]=await pool.query(`SELECT b.id bookingId,u.full_name name,COALESCE(bs.seat_number,'—') seat,b.payment_status paymentStatus,b.status,b.boarding_status boardingStatus
   FROM bookings b JOIN users u ON u.id=b.user_id LEFT JOIN booking_seats bs ON bs.booking_id=b.id
   WHERE b.trip_id=? AND b.status<>'Cancelled' ORDER BY bs.seat_number`,[t.id]);
  trips.push({id:t.id,from:t.origin,to:t.destination,date:t.trip_date,departure:t.departure_time,arrival:t.duration,status:t.driver_status||'Upcoming',passengers:Number(t.passengers||0),capacity:Number(t.capacity),availableSeats:Math.max(0,Number(t.capacity)-Number(t.usedSeats||0)),today:t.trip_date?String(t.trip_date).slice(0,10)===new Date().toISOString().slice(0,10):false,passengerList:manifest.map(p=>({bookingId:p.bookingId,name:p.name,seat:p.seat,paymentStatus:p.paymentStatus,status:p.boardingStatus||p.status}))});
 }
 const [[stats]]=await pool.query(`SELECT
 COALESCE((SELECT SUM(amount) FROM driver_earnings WHERE driver_user_id=?),0) totalEarnings,
 COALESCE((SELECT SUM(amount) FROM driver_earnings WHERE driver_user_id=? AND payment_status='Paid'),0) paidEarnings,
 COALESCE((SELECT SUM(amount) FROM driver_earnings WHERE driver_user_id=? AND payment_status='Pending'),0) pendingEarnings,
 COALESCE((SELECT SUM(amount) FROM driver_earnings WHERE driver_user_id=? AND DATE(created_at)=CURDATE()),0) todayEarnings,
 (SELECT COUNT(*) FROM trips WHERE driver_id=? AND driver_status='Completed') completedTrips,
 (SELECT COUNT(*) FROM bookings WHERE driver_id=? OR trip_id IN (SELECT id FROM trips WHERE driver_id=?)) totalBookings`,[id,id,id,id,id,id,id]);
 const [earnings]=await pool.query(`SELECT e.*,t.origin,t.destination FROM driver_earnings e JOIN trips t ON t.id=e.trip_id WHERE e.driver_user_id=? ORDER BY e.created_at DESC`,[id]);
 const [notifications]=await pool.query('SELECT id,title,body,created_at createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 12',[id]);
 const [buses]=await pool.query(`SELECT v.id,v.name,v.vehicle_type type,v.model,v.capacity,v.city,v.monthly_price monthlyPrice,v.yearly_price yearlyPrice
 FROM driver_vehicles v WHERE v.status='available' AND NOT EXISTS(SELECT 1 FROM driver_vehicle_subscriptions s WHERE s.vehicle_id=v.id AND s.status='active' AND CURDATE() BETWEEN s.starts_at AND s.ends_at) ORDER BY v.monthly_price`);
 const [reports]=await pool.query('SELECT id,category,description,status,created_at createdAt FROM driver_support_reports WHERE driver_user_id=? ORDER BY created_at DESC',[id]);
 const [messages]=await pool.query('SELECT id,body,attachment,created_at createdAt,(sender_user_id=?) mine FROM driver_admin_messages WHERE driver_user_id=? ORDER BY created_at',[id,id]);
 res.json({vehicle,stats:{...stats,totalEarnings:Number(stats.totalEarnings),paidEarnings:Number(stats.paidEarnings),pendingEarnings:Number(stats.pendingEarnings),todayEarnings:Number(stats.todayEarnings),completedTrips:Number(stats.completedTrips),totalBookings:Number(stats.totalBookings)},trips,earnings:earnings.map(e=>({id:e.id,tripId:e.trip_id,date:e.created_at,route:`${e.origin} → ${e.destination}`,amount:Number(e.amount),status:e.payment_status})),notifications,buses,reports,messages});
}));

app.post('/api/driver/vehicles/subscribe',auth,allow('driver'),asyncRoute(async(req,res)=>{
 const {vehicleId,duration}=req.body||{};
 if(!['monthly','yearly'].includes(duration)) return res.status(400).json({message:'Choose a monthly or yearly subscription.'});
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const [[vehicle]]=await conn.query('SELECT * FROM driver_vehicles WHERE id=? AND status=\'available\' FOR UPDATE',[vehicleId]);
  if(!vehicle){await conn.rollback();return res.status(404).json({message:'This vehicle is no longer available.'});}
  const [[overlap]]=await conn.query(`SELECT id FROM driver_vehicle_subscriptions WHERE vehicle_id=? AND status='active' AND starts_at<=DATE_ADD(CURDATE(),INTERVAL IF(?='yearly',1,0) YEAR) AND ends_at>=CURDATE() FOR UPDATE`,[vehicleId,duration]);
  if(overlap){await conn.rollback();return res.status(409).json({message:'This vehicle is already subscribed during the selected period.'});}
  const [[current]]=await conn.query('SELECT id FROM driver_vehicle_subscriptions WHERE driver_user_id=? AND status=\'active\' AND ends_at>=CURDATE() FOR UPDATE',[req.user.id]);
  if(current){await conn.rollback();return res.status(409).json({message:'You already have an active vehicle linked to your profile.'});}
  const months=duration==='yearly'?12:1,amount=duration==='yearly'?vehicle.yearly_price:vehicle.monthly_price;
  await conn.query(`INSERT INTO driver_vehicle_subscriptions(id,vehicle_id,driver_user_id,duration,starts_at,ends_at,amount,status)
   VALUES(?,?,?,?,CURDATE(),DATE_ADD(CURDATE(),INTERVAL ? MONTH),?,'active')`,[randomUUID(),vehicleId,req.user.id,duration,months,amount]);
  await conn.commit();res.json({message:'Vehicle subscription confirmed and linked to your profile.'});
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}));

app.post('/api/driver/trips/:id/start',auth,allow('driver'),asyncRoute(async(req,res)=>{
 const [result]=await pool.query("UPDATE trips SET driver_status='In Progress',is_public=0 WHERE id=? AND driver_id=? AND driver_status='Upcoming'",[req.params.id,req.user.id]);
 if(!result.affectedRows)return res.status(409).json({message:'This trip cannot be started. Check its assignment and status.'});
 const [passengers]=await pool.query("SELECT DISTINCT b.user_id FROM bookings b WHERE b.trip_id=? AND b.status='Confirmed'",[req.params.id]);
 for(const p of passengers)await pool.query('INSERT INTO notifications(id,user_id,title,body,notification_type,related_id) VALUES(?,?,?,?,?,?)',[randomUUID(),p.user_id,'Trip started','Your driver has started the trip. Please be ready.','trip',req.params.id]);
 res.json({message:'Trip started. Passenger booking has been closed.'});
}));
app.post('/api/driver/trips/:id/complete',auth,allow('driver'),asyncRoute(async(req,res)=>{
 const [result]=await pool.query("UPDATE trips SET driver_status='Completed',actual_arrival_at=NOW(),is_public=0 WHERE id=? AND driver_id=? AND driver_status='In Progress'",[req.params.id,req.user.id]);
 if(!result.affectedRows)return res.status(409).json({message:'Only an in-progress trip can be completed.'});
 const [[total]]=await pool.query("SELECT COALESCE(SUM(total_price),0) amount FROM bookings WHERE trip_id=? AND status IN ('Confirmed','Completed')",[req.params.id]);
 await pool.query("UPDATE bookings SET status='Completed',completed_at=NOW() WHERE trip_id=? AND status='Confirmed'",[req.params.id]);
 await pool.query("INSERT IGNORE INTO driver_earnings(id,driver_user_id,trip_id,amount,payment_status) VALUES(?,?,?,?,'Pending')",[randomUUID(),req.user.id,req.params.id,Number(total.amount)]);
 res.json({message:'Trip completed. Earnings have been recorded.'});
}));
app.post('/api/driver/trips/:id/notify',auth,allow('driver'),asyncRoute(async(req,res)=>{
 const [passengers]=await pool.query("SELECT DISTINCT b.user_id FROM bookings b WHERE b.trip_id=? AND b.status='Confirmed'",[req.params.id]);
 for(const p of passengers)await pool.query('INSERT INTO notifications(id,user_id,title,body,notification_type,related_id) VALUES(?,?,?,?,?,?)',[randomUUID(),p.user_id,'Trip reminder','Your driver sent an update about your upcoming trip.','trip',req.params.id]);
 res.json({message:`Notification sent to ${passengers.length} passengers.`});
}));
app.post('/api/driver/scan',auth,allow('driver'),asyncRoute(async(req,res)=>{
 const code=String(req.body?.code||'').trim();
 const [[booking]]=await pool.query(`SELECT b.*,t.driver_id FROM bookings b JOIN trips t ON t.id=b.trip_id WHERE (b.ticket_code=? OR b.id=?) AND t.driver_id=?`,[code,code,req.user.id]);
 if(!booking)return res.status(404).json({message:'Invalid booking: this code is not assigned to your trip.'});
 if(booking.status==='Cancelled')return res.status(409).json({message:'Cancelled booking: passenger cannot board.'});
 if(booking.boarding_status==='Boarded'||booking.boarded_at)return res.status(409).json({message:'Already used: this ticket has been checked in.'});
 if(booking.status!=='Confirmed')return res.status(409).json({message:'Invalid booking status.'});
 await pool.query("UPDATE bookings SET boarding_status='Boarded',boarded_at=NOW() WHERE id=?",[booking.id]);
 res.json({message:'Valid booking. Passenger check-in completed.'});
}));
app.post('/api/driver/chat',auth,allow('driver'),asyncRoute(async(req,res)=>{
 const body=String(req.body?.body||'').trim(),attachment=req.body?.attachment||null;if(!body&&!attachment)return res.status(400).json({message:'Write a message or attach a photo first.'});
 await pool.query('INSERT INTO driver_admin_messages(id,driver_user_id,sender_user_id,body,attachment) VALUES(?,?,?,?,?)',[randomUUID(),req.user.id,req.user.id,body,attachment]);
 res.json({message:'Message sent to management.'});
}));
app.post('/api/driver/support',auth,allow('driver'),asyncRoute(async(req,res)=>{
 const {category,description}=req.body||{};
 const valid=['Technical Support','Lost Items','Trip Issues','Maintenance Requests'];
 if(!valid.includes(category)||!String(description||'').trim())return res.status(400).json({message:'Choose a category and describe the issue.'});
 await pool.query('INSERT INTO driver_support_reports(id,driver_user_id,category,description) VALUES(?,?,?,?)',[randomUUID(),req.user.id,category,String(description).slice(0,3000)]);
 res.json({message:'Support request submitted successfully.'});
}));
app.get('/api/admin/drivers/:driverId/messages',auth,allow('admin'),asyncRoute(async(req,res)=>{
 const [rows]=await pool.query('SELECT id,body,attachment,sender_user_id,created_at FROM driver_admin_messages WHERE driver_user_id=? ORDER BY created_at',[req.params.driverId]);
 res.json({messages:rows});
}));
app.post('/api/admin/drivers/:driverId/messages',auth,allow('admin'),asyncRoute(async(req,res)=>{
 const body=String(req.body?.body||'').trim(),attachment=req.body?.attachment||null;
 if(!body&&!attachment)return res.status(400).json({message:'Write a reply or attach a file.'});
 const [[driver]]=await pool.query("SELECT id FROM users WHERE id=? AND role='driver'",[req.params.driverId]);
 if(!driver)return res.status(404).json({message:'Driver account not found.'});
 await pool.query('INSERT INTO driver_admin_messages(id,driver_user_id,sender_user_id,body,attachment) VALUES(?,?,?,?,?)',[randomUUID(),req.params.driverId,req.user.id,body,attachment]);
 await pool.query('INSERT INTO notifications(id,user_id,title,body,notification_type) VALUES(?,?,?,?,?)',[randomUUID(),req.params.driverId,'New admin message',body||'Management sent you an attachment.','admin_message']);
 res.json({message:'Reply sent to driver.'});
}));
app.get('/api/admin/driver-support',auth,allow('admin'),asyncRoute(async(_req,res)=>{
 const [rows]=await pool.query(`SELECT r.*,u.full_name driverName,u.phone FROM driver_support_reports r JOIN users u ON u.id=r.driver_user_id ORDER BY r.created_at DESC`);
 res.json({reports:rows});
}));
app.patch('/api/admin/driver-support/:id',auth,allow('admin'),asyncRoute(async(req,res)=>{
 const valid=['Submitted','Under Review','In Progress','Resolved','Rejected'];
 if(!valid.includes(req.body?.status))return res.status(400).json({message:'Invalid support status.'});
 const [[report]]=await pool.query('SELECT driver_user_id FROM driver_support_reports WHERE id=?',[req.params.id]);if(!report)return res.status(404).json({message:'Support request not found.'});await pool.query('UPDATE driver_support_reports SET status=? WHERE id=?',[req.body.status,req.params.id]);await pool.query('INSERT INTO notifications(id,user_id,title,body,notification_type,related_id) VALUES(?,?,?,?,?,?)',[randomUUID(),report.driver_user_id,'Support request updated',`Your support request status is now ${req.body.status}.`,'support',req.params.id]);
 res.json({message:'Support request status updated.'});
}));



const tripSelect = `SELECT
  t.*,
  d.full_name AS driverName,
  d.photo AS driverPhoto,
  d.phone AS driverPhone,

  (SELECT COUNT(*)
   FROM bookings bc
   WHERE bc.trip_id = t.id
   AND bc.status IN ('Confirmed', 'Completed')) AS bookingCount,

  (SELECT GROUP_CONCAT(bs.seat_number ORDER BY bs.seat_number)
   FROM booking_seats bs
   JOIN bookings bb ON bb.id = bs.booking_id
   WHERE bs.trip_id = t.id
   AND bb.status = 'Confirmed') AS occupiedSeats,

  GREATEST(0, t.capacity - (
    SELECT COUNT(*)
    FROM booking_seats bs
    JOIN bookings bb ON bb.id = bs.booking_id
    WHERE bs.trip_id = t.id
    AND bb.status = 'Confirmed'
  )) AS availableSeats

  FROM trips t
  LEFT JOIN drivers d ON d.id = t.driver_id`;
const shapeTrip = t => ({ id:t.id, from:t.origin, to:t.destination, duration:t.duration, price:Number(t.price), distance:t.distance, capacity:Number(t.capacity), departure:t.departure_time, availableSeats:Number(t.availableSeats), busName:t.bus_name, plateLetters:t.plate_letters, plateNumbers:t.plate_numbers, driverId:t.driver_id, driverName:t.driverName || 'Driver not assigned', driverPhoto:t.driverPhoto, driverPhone:t.driverPhone, university:t.university || null, destinationCategory:t.destination_category || 'General destination', isPublic:Boolean(t.is_public), bookingCount:Number(t.bookingCount || 0), occupiedSeats:String(t.occupiedSeats||'').split(',').filter(Boolean).map(Number), tripDate:t.trip_date || null });

app.get('/api/trips', asyncRoute(async (req, res) => {
  const from = `%${String(req.query.from || '')}%`, to = `%${String(req.query.to || '')}%`;
  const [trips] = await pool.query(`${tripSelect} WHERE t.origin LIKE ? AND t.destination LIKE ? AND t.is_public=1 ORDER BY t.departure_time`, [from, to]);
  res.json({ trips: trips.map(shapeTrip) });
}));

app.get('/api/trips/:id/seats',asyncRoute(async(req,res)=>{const [[trip]]=await pool.query('SELECT capacity FROM trips WHERE id=?',[req.params.id]);if(!trip)return res.status(404).json({message:'Trip not found.'});const [rows]=await pool.query("SELECT bs.seat_number FROM booking_seats bs JOIN bookings b ON b.id=bs.booking_id WHERE bs.trip_id=? AND b.status='Confirmed'",[req.params.id]);res.json({capacity:Number(trip.capacity),occupied:rows.map(x=>Number(x.seat_number))});}));

app.get('/api/trips/recommendations', auth, allow('passenger'), asyncRoute(async (req, res) => {
  const university = req.user.user_type === 'student' ? req.user.university : null;
  const [rows] = await pool.query(`${tripSelect}
    WHERE t.is_public=1
    ORDER BY t.departure_time`, []);
  const trips = rows.map(shapeTrip);
  let universityTrips = [];
  if (university) {
    const [universityDemand] = await pool.query(`SELECT b.trip_id AS tripId, COUNT(*) AS demandCount
      FROM bookings b JOIN users u ON u.id=b.user_id
      WHERE u.role='passenger' AND u.user_type='student' AND u.university=? AND b.status IN ('Confirmed','Completed')
      GROUP BY b.trip_id`, [university]);
    const demand = new Map(universityDemand.map(x => [x.tripId, Number(x.demandCount)]));
    universityTrips = trips.filter(t => t.university === university || demand.has(t.id))
      .map(t => ({ ...t, universityDemand: demand.get(t.id) || 0 }))
      .sort((a,b) => b.universityDemand-a.universityDemand || b.bookingCount-a.bookingCount);
  }
  const [history] = await pool.query(`SELECT t.destination, COUNT(*) AS usesCount
    FROM bookings b JOIN trips t ON t.id=b.trip_id
    WHERE b.user_id=? AND b.status IN ('Confirmed','Completed')
    GROUP BY t.destination ORDER BY usesCount DESC LIMIT 5`, [req.user.id]);
  const frequentDestinations = new Set(history.map(x => x.destination));
  const recommendedTrips = [...trips].sort((a,b) => {
    const aPersonal = frequentDestinations.has(a.to) ? 1 : 0;
    const bPersonal = frequentDestinations.has(b.to) ? 1 : 0;
    const aUniversity = university && a.university === university ? 1 : 0;
    const bUniversity = university && b.university === university ? 1 : 0;
    return (bPersonal*4+bUniversity*3+b.bookingCount)-(aPersonal*4+aUniversity*3+a.bookingCount);
  }).slice(0,6);
  const popularTrips = [...trips].sort((a,b) => b.bookingCount-a.bookingCount).slice(0,6);
  res.json({ university, universityTrips: universityTrips.slice(0,6), popularTrips, recommendedTrips, hasBookingHistory:history.length>0 });
}));

app.post('/api/bookings', auth, allow('passenger'), asyncRoute(async (req, res) => {
  const { tripId, paymentMethod = 'Cash', seats = [1] } = req.body || {};

  const requestedSeats = [...new Set(
    (Array.isArray(seats) ? seats : []).map(Number)
  )];

  if (!tripId) {
    return res.status(400).json({ message: 'Trip ID is required.' });
  }

  if (!requestedSeats.length || requestedSeats.some(
    n => !Number.isInteger(n) || n < 1
  )) {
    return res.status(400).json({
      message: 'Choose at least one valid seat.'
    });
  }

  if (!['Cash', 'Vodafone Cash'].includes(paymentMethod)) {
    return res.status(400).json({
      message: 'Invalid payment method.'
    });
  }

  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [tripRows] = await conn.query(
      'SELECT * FROM trips WHERE id = ? FOR UPDATE',
      [tripId]
    );

    const trip = tripRows[0];

    if (!trip || !trip.is_public) {
      await conn.rollback();
      return res.status(404).json({ message: 'Trip is not available for booking.' });
    }

    if (requestedSeats.some(n => n > Number(trip.capacity))) {
      await conn.rollback();
      return res.status(400).json({
        message: 'Selected seat is outside this bus capacity.'
      });
    }

    const [taken] = await conn.query(
      `SELECT bs.seat_number
       FROM booking_seats bs
       JOIN bookings b ON b.id = bs.booking_id
       WHERE bs.trip_id = ?
       AND bs.seat_number IN (?)
       AND b.status = 'Confirmed'
       FOR UPDATE`,
      [tripId, requestedSeats]
    );

    if (taken.length) {
      await conn.rollback();
      return res.status(409).json({
        message: `Seat ${taken[0].seat_number} is no longer available.`
      });
    }

    const [countRows] = await conn.query(
      `SELECT COUNT(*) AS usedSeats
       FROM booking_seats bs
       JOIN bookings b ON b.id = bs.booking_id
       WHERE bs.trip_id = ?
       AND b.status = 'Confirmed'`,
      [tripId]
    );

    const usedSeats = Number(countRows[0].usedSeats);

    if (usedSeats + requestedSeats.length > Number(trip.capacity)) {
      await conn.rollback();
      return res.status(409).json({
        message: 'This trip is full.'
      });
    }

    const id = `BK-${randomUUID().slice(0, 8).toUpperCase()}`;
    const ticketCode = `RAMA-${randomUUID().slice(0, 12).toUpperCase()}`;

    const [[history]] = await conn.query(
      `SELECT COUNT(*) AS trips
       FROM bookings
       WHERE user_id = ?
       AND status IN ('Confirmed', 'Completed')`,
      [req.user.id]
    );

    const discountRate = req.user.user_type === 'student'
      ? (Number(history.trips) >= 10 ? 0.15
        : Number(history.trips) >= 5 ? 0.10
        : Number(history.trips) >= 3 ? 0.05 : 0)
      : 0;

    const subtotal = Number(trip.price) * requestedSeats.length;
    const discountAmount = Number((subtotal * discountRate).toFixed(2));
    const total = Number((subtotal - discountAmount).toFixed(2));

    const [drivers] = await conn.query(
      'SELECT driver_id FROM trips WHERE id = ?',
      [tripId]
    );

    await conn.query(
      `INSERT INTO bookings
       (id, user_id, trip_id, driver_id, ticket_code,
        payment_method, payment_status, status, total_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Confirmed', ?)`,
      [
        id,
        req.user.id,
        tripId,
        drivers[0]?.driver_id || null,
        ticketCode,
        paymentMethod,
        paymentMethod === 'Cash'
          ? 'Pay on arrival'
          : 'Pending manual confirmation',
        total
      ]
    );

    for (const seat of requestedSeats) {
      await conn.query(
        `INSERT INTO booking_seats
         (booking_id, trip_id, seat_number)
         VALUES (?, ?, ?)`,
        [id, tripId, seat]
      );
    }

    await conn.query(
      `INSERT INTO notifications
       (id, user_id, title, body, notification_type, related_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        randomUUID(),
        req.user.id,
        'Booking confirmed',
        `Your trip ${trip.origin} → ${trip.destination} is confirmed.`,
        'booking',
        id
      ]
    );

    await conn.commit();

    const [created] = await pool.query(
      `SELECT b.*,
        (SELECT GROUP_CONCAT(seat_number ORDER BY seat_number)
         FROM booking_seats
         WHERE booking_id = b.id) AS seat_numbers,
        t.origin, t.destination, t.departure_time,
        t.duration, t.distance, t.bus_name,
        t.plate_letters, t.plate_numbers,
        d.full_name AS driver_name,
        d.photo AS driver_photo,
        d.phone AS driver_phone
       FROM bookings b
       JOIN trips t ON t.id = b.trip_id
       LEFT JOIN drivers d ON d.id = b.driver_id
       WHERE b.id = ?`,
      [id]
    );

    const b = created[0];

    res.status(201).json({
      booking: {
        id: b.id,
        userId: b.user_id,
        tripId: b.trip_id,
        driverId: b.driver_id,
        ticketCode: b.ticket_code,
        paymentMethod: b.payment_method,
        paymentStatus: b.payment_status,
        status: b.status,
        totalPrice: Number(b.total_price),
        seatNumbers: requestedSeats,
        discountAmount,
        createdAt: b.created_at,
        trip: {
          id: b.trip_id,
          from: b.origin,
          to: b.destination,
          departure: b.departure_time,
          duration: b.duration,
          distance: b.distance,
          price: Number(b.total_price),
          busName: b.bus_name,
          plateLetters: b.plate_letters,
          plateNumbers: b.plate_numbers,
          driverName: b.driver_name,
          driverPhoto: b.driver_photo,
          driverPhone: b.driver_phone
        }
      }
    });

  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}));

app.get('/api/bookings/mine', auth, allow('passenger'), asyncRoute(async (req, res) => {
  const [rows] = await pool.query(`SELECT b.*,(SELECT GROUP_CONCAT(seat_number ORDER BY seat_number) FROM booking_seats WHERE booking_id=b.id) AS seat_numbers,(SELECT status FROM cancellation_requests cr WHERE cr.booking_id=b.id ORDER BY cr.created_at DESC LIMIT 1) AS cancellationRequestStatus,t.origin,t.destination,t.departure_time,t.duration,t.distance,t.bus_name,t.plate_letters,t.plate_numbers,d.full_name AS driver_name,d.photo AS driver_photo,d.phone AS driver_phone FROM bookings b JOIN trips t ON t.id=b.trip_id LEFT JOIN drivers d ON d.id=b.driver_id WHERE b.user_id=? ORDER BY b.created_at DESC`, [req.user.id]);
  res.json({ bookings: rows.map(b => ({ id:b.id, userId:b.user_id, tripId:b.trip_id, driverId:b.driver_id, ticketCode:b.ticket_code, paymentMethod:b.payment_method, paymentStatus:b.payment_status, status:b.status, totalPrice:Number(b.total_price), seatNumbers:String(b.seat_numbers||'').split(',').filter(Boolean).map(Number), discountAmount:Number(b.discount_amount||0), cancellationRequestStatus:b.cancellationRequestStatus||null, createdAt:b.created_at, completedAt:b.completed_at, trip:{id:b.trip_id,from:b.origin,to:b.destination,departure:b.departure_time,duration:b.duration,distance:b.distance,price:Number(b.total_price),busName:b.bus_name,plateLetters:b.plate_letters,plateNumbers:b.plate_numbers,driverName:b.driver_name,driverPhoto:b.driver_photo,driverPhone:b.driver_phone} })) });
}));

app.get('/api/bookings/:id/ticket', auth, allow('passenger','admin'), asyncRoute(async (req, res) => {
  const [rows] = await pool.query(`SELECT b.*,(SELECT GROUP_CONCAT(seat_number ORDER BY seat_number) FROM booking_seats WHERE booking_id=b.id) AS seat_numbers,(SELECT status FROM cancellation_requests cr WHERE cr.booking_id=b.id ORDER BY cr.created_at DESC LIMIT 1) AS cancellationRequestStatus,t.origin,t.destination,t.departure_time,t.duration,u.full_name,d.full_name AS driver_name,d.photo AS driver_photo,d.phone AS driver_phone,t.bus_name,t.plate_letters,t.plate_numbers FROM bookings b JOIN trips t ON t.id=b.trip_id JOIN users u ON u.id=b.user_id LEFT JOIN drivers d ON d.id=b.driver_id WHERE b.id=?`, [req.params.id]);
  const b = rows[0];
  if (!b || (req.user.role !== 'admin' && b.user_id !== req.user.id)) return res.status(404).json({ message: 'Ticket not found.' });
  res.json({ ticket:{ bookingId:b.id, ticketCode:b.ticket_code, passenger:b.full_name, from:b.origin, to:b.destination, departure:b.departure_time, duration:b.duration, status:b.status, paymentStatus:b.payment_status, seatNumbers:String(b.seat_numbers||'').split(',').filter(Boolean).map(Number), createdAt:b.created_at, busName:b.bus_name, plateLetters:b.plate_letters, plateNumbers:b.plate_numbers, driverName:b.driver_name || 'Driver not assigned', driverPhoto:b.driver_photo, driverPhone:b.driver_phone } });
}));

app.patch('/api/bookings/:id/cancel', auth, allow('passenger'), asyncRoute(async (req, res) => {
 const [rows]=await pool.query('SELECT * FROM bookings WHERE id=? AND user_id=?',[req.params.id,req.user.id]);const b=rows[0];if(!b)return res.status(404).json({message:'Booking not found.'});if(b.status!=='Confirmed')return res.status(400).json({message:'Only confirmed bookings can request cancellation.'});
 const [existing]=await pool.query('SELECT id,status FROM cancellation_requests WHERE booking_id=?',[b.id]);let id;if(existing.length){if(existing[0].status==='pending')return res.status(409).json({message:'A cancellation request is already pending.'});id=existing[0].id;await pool.query("UPDATE cancellation_requests SET status='pending',reason=?,reviewed_by=NULL,reviewed_at=NULL,created_at=NOW() WHERE id=?",[String(req.body?.reason||'Customer requested cancellation').slice(0,500),id]);}else{id=randomUUID();await pool.query("INSERT INTO cancellation_requests(id,booking_id,user_id,reason) VALUES(?,?,?,?)",[id,b.id,req.user.id,String(req.body?.reason||'Customer requested cancellation').slice(0,500)]);}
 await pool.query('INSERT INTO notifications(id,user_id,title,body,notification_type,related_id) VALUES(?,?,?,?,?,?)',[randomUUID(),req.user.id,'Cancellation request received','Your cancellation request is waiting for review.','cancellation',b.id]);res.status(202).json({message:'Cancellation request submitted for review.',requestId:id});
}));

app.patch('/api/profile', auth, asyncRoute(async (req, res) => {
  const { fullName, phone, university, photo } = req.body || {};
  if (typeof fullName === 'string' && !fullName.trim()) return res.status(400).json({ message: 'Name cannot be empty.' });
  if (photo && (!/^data:image\/(png|jpeg|webp);base64,/.test(photo) || photo.length > 3_000_000)) return res.status(400).json({ message: 'Choose an image smaller than 2 MB.' });
  await pool.query('UPDATE users SET full_name=COALESCE(?,full_name), phone=COALESCE(?,phone), university=COALESCE(?,university), photo=COALESCE(?,photo) WHERE id=?', [fullName?.trim() ?? null, phone ?? null, req.user.user_type === 'student' ? (university ?? null) : null, photo ?? null, req.user.id]);
  const [rows] = await pool.query('SELECT * FROM users WHERE id=?', [req.user.id]);
  res.json({ user:publicUser(rows[0]) });
}));

app.get('/api/profile/stats', auth, allow('passenger'), asyncRoute(async (req, res) => {
  const [[stats]] = await pool.query(`SELECT COUNT(*) AS total, SUM(status IN ('Confirmed','Completed')) AS eligible, SUM(status='Completed') AS completed, SUM(status='Cancelled') AS cancelled, SUM(status='Confirmed') AS upcoming FROM bookings WHERE user_id=?`, [req.user.id]);
  const [[points]] = await pool.query('SELECT points FROM users WHERE id=?', [req.user.id]);
  res.json({ stats:{ total:Number(stats.total||0), eligible:Number(stats.eligible||0), completed:Number(stats.completed||0), cancelled:Number(stats.cancelled||0), upcoming:Number(stats.upcoming||0), points:Number(points.points||0) } });
}));

app.get('/api/drivers', asyncRoute(async (_req, res) => {
  const [rows] = await pool.query('SELECT id,full_name AS fullName,photo,phone FROM drivers ORDER BY full_name');
  res.json({ drivers:rows });
}));

app.get('/api/reviews', auth, allow('passenger','driver','admin'), asyncRoute(async (req, res) => {
  // Admin can moderate all reviews. Everyone else sees only reviews they wrote
  // or driver reviews addressed to their own driver account.
  const visibilitySql = req.user.role === 'admin'
    ? ''
    : "WHERE r.user_id = ? OR (r.review_type = 'driver' AND r.driver_id = ?)";
  const params = req.user.role === 'admin' ? [] : [req.user.id, req.user.id];
  const [rows] = await pool.query(`SELECT r.id, r.review_type AS type, r.score, r.comment, r.created_at AS createdAt, u.full_name AS userName, d.full_name AS driverName, b.id AS bookingId, t.origin, t.destination FROM reviews r JOIN users u ON u.id=r.user_id LEFT JOIN drivers d ON d.id=r.driver_id LEFT JOIN bookings b ON b.id=r.booking_id LEFT JOIN trips t ON t.id=b.trip_id ${visibilitySql} ORDER BY r.created_at DESC`, params);
  res.json({ reviews:rows });
}));

app.post('/api/reviews', auth, allow('passenger'), asyncRoute(async (req, res) => {
  const { type='trip', bookingId, driverId, score, comment='' } = req.body || {};
  if (!Number.isInteger(score) || score < 1 || score > 5) return res.status(400).json({ message: 'Choose between 1 and 5 stars.' });
  if (type === 'trip') {
    if (!bookingId) return res.status(400).json({ message: 'Choose a booked trip first.' });
    const [bookings] = await pool.query("SELECT id FROM bookings WHERE id=? AND user_id=? AND status<>\'Cancelled\'", [bookingId, req.user.id]);
    if (!bookings.length) return res.status(403).json({ message: 'You can review trips that you booked only.' });
    const [existing] = await pool.query("SELECT id FROM reviews WHERE user_id=? AND booking_id=? AND review_type='trip'", [req.user.id, bookingId]);
    if (existing.length) return res.status(409).json({ message: 'You have already reviewed this trip.' });
    await pool.query('INSERT INTO reviews (id,user_id,review_type,booking_id,score,comment) VALUES (?,?,\'trip\',?,?,?)', [randomUUID(), req.user.id, bookingId, score, String(comment).slice(0,1000)]);
  } else if (type === 'driver') {
    if (!driverId || !bookingId) return res.status(400).json({ message: 'Choose one of your booked trips and its driver.' });
    const [assigned] = await pool.query("SELECT id FROM bookings WHERE id=? AND user_id=? AND driver_id=? AND status<>'Cancelled'", [bookingId,req.user.id,driverId]);
    if (!assigned.length) return res.status(403).json({ message: 'You can review only a driver assigned to your booked trip.' });
    const [drivers] = await pool.query('SELECT id FROM drivers WHERE id=?', [driverId]);
    if (!drivers.length) return res.status(404).json({ message: 'Driver not found.' });
    const [existing] = await pool.query("SELECT id FROM reviews WHERE user_id=? AND driver_id=? AND review_type='driver'", [req.user.id, driverId]);
    if (existing.length) return res.status(409).json({ message: 'You have already reviewed this driver.' });
    await pool.query('INSERT INTO reviews (id,user_id,review_type,driver_id,score,comment) VALUES (?,?,\'driver\',?,?,?)', [randomUUID(), req.user.id, driverId, score, String(comment).slice(0,1000)]);
  } else return res.status(400).json({ message: 'Invalid review type.' });
  if (type === 'trip') await pool.query('UPDATE users SET points=points+5 WHERE id=?', [req.user.id]);
  res.status(201).json({ message:'Thank you for your review.' });
}));


// Admin operations: all access is checked server-side.
app.get('/api/employee/overview', auth, allow('admin'), asyncRoute(async (req,res)=>{
 const [[stats]]=await pool.query(`SELECT COUNT(*) totalBookings,SUM(status='Confirmed') activeBookings,SUM(status='Cancelled') cancelled,SUM(status='Completed') completed FROM bookings`);
 const [[issues]]=await pool.query(`SELECT COUNT(*) total FROM reviews WHERE score<=2`);
 const [[finance]]=await pool.query(`SELECT COALESCE(SUM(CASE WHEN payment_status='Paid' THEN total_price ELSE 0 END),0) revenue,(SELECT COALESCE(SUM(amount),0) FROM expenses) expenses FROM bookings`);
 const [pending]=await pool.query(`SELECT b.id,b.trip_id AS tripId,b.status,b.payment_status AS paymentStatus,b.total_price AS totalPrice,u.full_name AS passenger,t.origin,t.destination FROM bookings b JOIN users u ON u.id=b.user_id JOIN trips t ON t.id=b.trip_id WHERE b.status='Confirmed' ORDER BY b.created_at DESC LIMIT 20`);
 const [drivers]=await pool.query(`SELECT d.id,d.full_name AS fullName,d.phone,COUNT(DISTINCT b.id) trips,ROUND(AVG(r.score),1) rating,COUNT(DISTINCT r.id) reviews FROM drivers d LEFT JOIN bookings b ON b.driver_id=d.id LEFT JOIN reviews r ON r.driver_id=d.id GROUP BY d.id ORDER BY trips DESC`);
 const [reviews]=await pool.query(`SELECT r.id,r.score,r.comment,r.created_at createdAt,u.full_name userName,d.full_name driverName,CONCAT(t.origin,' → ',t.destination) tripName FROM reviews r JOIN users u ON u.id=r.user_id LEFT JOIN drivers d ON d.id=r.driver_id LEFT JOIN bookings b ON b.id=r.booking_id LEFT JOIN trips t ON t.id=b.trip_id ORDER BY r.created_at DESC LIMIT 30`);
 const [cancellations]=await pool.query(`SELECT cr.id requestId,b.id bookingId,u.full_name passenger,t.origin,t.destination,cr.reason,cr.created_at createdAt FROM cancellation_requests cr JOIN bookings b ON b.id=cr.booking_id JOIN users u ON u.id=cr.user_id JOIN trips t ON t.id=b.trip_id WHERE cr.status='pending' ORDER BY cr.created_at`);
 const [monthlyBookings]=await pool.query(`SELECT DATE_FORMAT(created_at,'%Y-%m') month,COUNT(*) bookings,COALESCE(SUM(CASE WHEN payment_status='Paid' THEN total_price ELSE 0 END),0) revenue FROM bookings WHERE created_at>=DATE_SUB(CURDATE(),INTERVAL 5 MONTH) GROUP BY month ORDER BY month`);
 const [routes]=await pool.query(`SELECT t.origin,t.destination,COUNT(b.id) bookings,COALESCE(SUM(CASE WHEN b.payment_status='Paid' THEN b.total_price ELSE 0 END),0) revenue FROM trips t LEFT JOIN bookings b ON b.trip_id=t.id GROUP BY t.id,t.origin,t.destination ORDER BY bookings DESC LIMIT 8`);
 const [trips]=await pool.query(`SELECT t.id,t.origin,t.destination,t.departure_time departure,t.capacity,t.price,t.distance,d.full_name driverName,COUNT(b.id) bookings,SUM(b.status='Confirmed') activeBookings,SUM(b.status='Completed') completed FROM trips t LEFT JOIN drivers d ON d.id=t.driver_id LEFT JOIN bookings b ON b.trip_id=t.id GROUP BY t.id,t.origin,t.destination,t.departure_time,t.capacity,t.price,t.distance,d.full_name ORDER BY t.id DESC`);
 const [tasks]=await pool.query(`SELECT id,title,description,status FROM employee_tasks WHERE assigned_to IS NULL OR assigned_to=? ORDER BY created_at DESC LIMIT 20`,[req.user.id]);
 const revenue=Number(finance.revenue||0), expenses=Number(finance.expenses||0);
 res.json({summary:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,Number(v||0)])),openIssues:Number(issues.total||0),finance:{revenue,expenses,netProfit:revenue-expenses,profitRate:revenue?((revenue-expenses)/revenue)*100:0},bookings:pending,drivers,reviews,tasks,cancellations,monthlyBookings:monthlyBookings.map(x=>({...x,bookings:Number(x.bookings),revenue:Number(x.revenue)})),routes:routes.map(x=>({...x,bookings:Number(x.bookings),revenue:Number(x.revenue)})),trips:trips.map(x=>({...x,bookings:Number(x.bookings||0),activeBookings:Number(x.activeBookings||0),completed:Number(x.completed||0)}))});
}));
app.patch('/api/employee/cancellations/:id',auth,allow('admin'),asyncRoute(async(req,res)=>{const {decision}=req.body||{};if(!['approved','rejected'].includes(decision))return res.status(400).json({message:'Choose approve or reject.'});const conn=await pool.getConnection();try{await conn.beginTransaction();const [rows]=await conn.query("SELECT * FROM cancellation_requests WHERE id=? AND status='pending' FOR UPDATE",[req.params.id]);const request=rows[0];if(!request){await conn.rollback();return res.status(404).json({message:'Cancellation request is no longer pending.'});}await conn.query('UPDATE cancellation_requests SET status=?,reviewed_by=?,reviewed_at=NOW() WHERE id=?',[decision,req.user.id,request.id]);if(decision==='approved'){await conn.query("UPDATE bookings SET status='Cancelled',cancelled_at=NOW() WHERE id=? AND status='Confirmed'",[request.booking_id]);await conn.query('DELETE FROM booking_seats WHERE booking_id=?',[request.booking_id]);}await conn.query('INSERT INTO notifications(id,user_id,title,body,notification_type,related_id) VALUES(?,?,?,?,?,?)',[randomUUID(),request.user_id,'Cancellation request '+decision,decision==='approved'?'Your booking cancellation was approved.':'Your booking cancellation was rejected.','cancellation',request.booking_id]);await conn.query('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)',[req.user.id,'booking.cancellation.'+decision,'booking',request.booking_id]);await conn.commit();res.json({message:'Cancellation request '+decision+'.'});}catch(e){await conn.rollback();throw e;}finally{conn.release();}}));
app.patch('/api/employee/tasks/:id',auth,allow('admin'),asyncRoute(async(req,res)=>{const {status}=req.body;if(!['open','in_progress','done'].includes(status))return res.status(400).json({message:'Invalid task status.'});const [r]=await pool.query('UPDATE employee_tasks SET status=? WHERE id=? AND (assigned_to IS NULL OR assigned_to=?)',[status,req.params.id,req.user.id]);if(!r.affectedRows)return res.status(404).json({message:'Task not found.'});await pool.query('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)',[req.user.id,'task.status.updated','task',req.params.id]);res.json({message:'Task updated.'});}));
app.get('/api/employee/chat/contacts',auth,allow('admin'),asyncRoute(async(_req,res)=>{const [drivers]=await pool.query('SELECT id,full_name AS name,phone,\'driver\' AS type FROM drivers ORDER BY full_name');const [investors]=await pool.query("SELECT id,full_name AS name,email,investor_type AS investorType,\'investor\' AS type FROM users WHERE role='investor' AND investor_status='approved' ORDER BY full_name");res.json({contacts:[...drivers,...investors]});}));
app.get('/api/employee/chat/:type/:id',auth,allow('admin'),asyncRoute(async(req,res)=>{const {type,id}=req.params;if(!['driver','investor'].includes(type))return res.status(400).json({message:'Invalid contact type.'});let conv;if(type==='driver'){const [rows]=await pool.query('SELECT * FROM conversations WHERE conversation_type=? AND participant_user_id=? AND driver_id=?',['driver',req.user.id,id]);conv=rows[0];if(!conv){const cid=randomUUID();await pool.query('INSERT INTO conversations(id,conversation_type,participant_user_id,driver_id) VALUES(?,?,?,?)',[cid,'driver',req.user.id,id]);conv={id:cid};}}else{const [rows]=await pool.query('SELECT * FROM conversations WHERE conversation_type=? AND participant_user_id=? AND other_user_id=?',['investor',req.user.id,id]);conv=rows[0];if(!conv){const [investor]=await pool.query("SELECT id FROM users WHERE id=? AND role='investor' AND investor_status='approved'",[id]);if(!investor.length)return res.status(404).json({message:'Investor not found or not approved.'});const cid=randomUUID();await pool.query('INSERT INTO conversations(id,conversation_type,participant_user_id,other_user_id) VALUES(?,?,?,?)',[cid,'investor',req.user.id,id]);conv={id:cid};}}
const [messages]=await pool.query('SELECT m.id,m.body,m.created_at createdAt,m.sender_user_id senderId,u.full_name senderName FROM messages m JOIN users u ON u.id=m.sender_user_id WHERE m.conversation_id=? ORDER BY m.created_at',[conv.id]);res.json({conversationId:conv.id,messages});}));
app.post('/api/employee/chat/:type/:id',auth,allow('admin'),asyncRoute(async(req,res)=>{const body=String(req.body.body||'').trim();if(!body||body.length>4000)return res.status(400).json({message:'Message must contain 1–4000 characters.'});const type=req.params.type;let conv;if(type==='driver'){const [rows]=await pool.query('SELECT id FROM conversations WHERE conversation_type=? AND participant_user_id=? AND driver_id=?',['driver',req.user.id,req.params.id]);conv=rows[0];if(!conv){const cid=randomUUID();await pool.query('INSERT INTO conversations(id,conversation_type,participant_user_id,driver_id) VALUES(?,?,?,?)',[cid,'driver',req.user.id,req.params.id]);conv={id:cid};}}else if(type==='investor'){const [rows]=await pool.query('SELECT id FROM conversations WHERE conversation_type=? AND participant_user_id=? AND other_user_id=?',['investor',req.user.id,req.params.id]);conv=rows[0];}if(!conv)return res.status(404).json({message:'Conversation not found.'});const id=randomUUID();await pool.query('INSERT INTO messages(id,conversation_id,sender_user_id,body) VALUES(?,?,?,?)',[id,conv.id,req.user.id,body]);res.status(201).json({message:'Message sent.',id});}));
app.get('/api/driver/conversations',auth,allow('driver'),asyncRoute(async(req,res)=>{const [rows]=await pool.query(`SELECT c.id conversationId,u.full_name employeeName,(SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) lastMessage,(SELECT m.created_at FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) lastAt FROM conversations c JOIN users u ON u.id=c.participant_user_id WHERE c.conversation_type='driver' AND c.driver_id=? ORDER BY lastAt DESC`,[req.user.id]);res.json({conversations:rows});}));
app.get('/api/driver/conversations/:id/messages',auth,allow('driver'),asyncRoute(async(req,res)=>{const [allowed]=await pool.query("SELECT id FROM conversations WHERE id=? AND conversation_type='driver' AND driver_id=?",[req.params.id,req.user.id]);if(!allowed.length)return res.status(404).json({message:'Conversation not found.'});const [messages]=await pool.query('SELECT m.id,m.body,m.created_at createdAt,m.sender_user_id senderId,u.full_name senderName FROM messages m JOIN users u ON u.id=m.sender_user_id WHERE m.conversation_id=? ORDER BY m.created_at',[req.params.id]);res.json({messages});}));
app.post('/api/driver/conversations/:id/messages',auth,allow('driver'),asyncRoute(async(req,res)=>{const body=String(req.body.body||'').trim();if(!body||body.length>4000)return res.status(400).json({message:'Message must contain 1–4000 characters.'});const [allowed]=await pool.query("SELECT id FROM conversations WHERE id=? AND conversation_type='driver' AND driver_id=?",[req.params.id,req.user.id]);if(!allowed.length)return res.status(404).json({message:'Conversation not found.'});const id=randomUUID();await pool.query('INSERT INTO messages(id,conversation_id,sender_user_id,body) VALUES(?,?,?,?)',[id,req.params.id,req.user.id,body]);res.status(201).json({id,message:'Message sent.'});}));

app.get('/api/notifications', auth, asyncRoute(async(req,res)=>{
  const [rows] = await pool.query(
    `SELECT
      id,
      title,
      body,
      notification_type AS type,
      related_id AS relatedId,
      read_at AS readAt,
      created_at AS createdAt
     FROM notifications
     WHERE user_id=?
     ORDER BY created_at DESC
     LIMIT 50`,
    [req.user.id]
  );

  res.json({ notifications: rows });
}));
app.patch('/api/notifications/:id/read',auth,asyncRoute(async(req,res)=>{const [r]=await pool.query('UPDATE notifications SET read_at=NOW() WHERE id=? AND user_id=?',[req.params.id,req.user.id]);if(!r.affectedRows)return res.status(404).json({message:'Notification not found.'});res.json({message:'Marked as read.'});}));
// Customer support chat: passengers can only open their own Admin conversation.
async function ensureSupportConversation(userId){
 const [rows]=await pool.query('SELECT id FROM support_conversations WHERE participant_user_id=?',[userId]);
 if(rows.length)return rows[0].id;
 const id=randomUUID();
 await pool.query('INSERT INTO support_conversations(id,participant_user_id) VALUES(?,?)',[id,userId]);
 return id;
}
app.get('/api/support/messages',auth,allow('passenger','investor'),asyncRoute(async(req,res)=>{
 const conversationId=await ensureSupportConversation(req.user.id);
 const [messages]=await pool.query('SELECT m.id,m.body,m.created_at createdAt,m.sender_user_id senderId,u.full_name senderName FROM support_messages m JOIN users u ON u.id=m.sender_user_id WHERE m.conversation_id=? ORDER BY m.created_at',[conversationId]);
 res.json({conversationId,messages});
}));
app.post('/api/support/messages',auth,allow('passenger','investor'),asyncRoute(async(req,res)=>{
 const body=String(req.body.body||'').trim();if(!body||body.length>4000)return res.status(400).json({message:'Message must contain 1–4000 characters.'});
 const conversationId=await ensureSupportConversation(req.user.id);const id=randomUUID();
 await pool.query('INSERT INTO support_messages(id,conversation_id,sender_user_id,body) VALUES(?,?,?,?)',[id,conversationId,req.user.id,body]);
 res.status(201).json({id,message:'Message sent to RAMA Ride support.'});
}));
app.get('/api/admin/support/contacts',auth,allow('admin'),asyncRoute(async(_req,res)=>{
 const [contacts]=await pool.query(`SELECT u.id,u.full_name name,u.email,u.role,u.user_type userType,u.investor_type investorType,u.investor_status investorStatus,sc.id conversationId,(SELECT body FROM support_messages sm WHERE sm.conversation_id=sc.id ORDER BY sm.created_at DESC LIMIT 1) lastMessage,(SELECT created_at FROM support_messages sm WHERE sm.conversation_id=sc.id ORDER BY sm.created_at DESC LIMIT 1) lastAt FROM users u LEFT JOIN support_conversations sc ON sc.participant_user_id=u.id WHERE u.role IN ('passenger','investor') ORDER BY lastAt DESC,u.created_at DESC`);
 res.json({contacts});
}));
app.get('/api/admin/support/:userId/messages',auth,allow('admin'),asyncRoute(async(req,res)=>{
 const [users]=await pool.query("SELECT id FROM users WHERE id=? AND role IN ('passenger','investor')",[req.params.userId]);if(!users.length)return res.status(404).json({message:'Contact not found.'});
 const conversationId=await ensureSupportConversation(req.params.userId);
 const [messages]=await pool.query('SELECT m.id,m.body,m.created_at createdAt,m.sender_user_id senderId,u.full_name senderName FROM support_messages m JOIN users u ON u.id=m.sender_user_id WHERE m.conversation_id=? ORDER BY m.created_at',[conversationId]);res.json({conversationId,messages});
}));
app.post('/api/admin/support/:userId/messages',auth,allow('admin'),asyncRoute(async(req,res)=>{
 const body=String(req.body.body||'').trim();if(!body||body.length>4000)return res.status(400).json({message:'Message must contain 1–4000 characters.'});
 const [users]=await pool.query("SELECT id FROM users WHERE id=? AND role IN ('passenger','investor')",[req.params.userId]);if(!users.length)return res.status(404).json({message:'Contact not found.'});
 const conversationId=await ensureSupportConversation(req.params.userId);const id=randomUUID();await pool.query('INSERT INTO support_messages(id,conversation_id,sender_user_id,body) VALUES(?,?,?,?)',[id,conversationId,req.user.id,body]);res.status(201).json({id,message:'Message sent.'});
}));

app.get('/api/admin/trips',auth,allow('admin'),asyncRoute(async(_req,res)=>{const [rows]=await pool.query('SELECT id,origin,destination,duration,price,distance,capacity,departure_time departure,trip_date tripDate,university,destination_category category,is_public isPublic,driver_id driverId FROM trips ORDER BY trip_date,departure_time');res.json({trips:rows});}));
app.post('/api/admin/trips',auth,allow('admin'),asyncRoute(async(req,res)=>{const {id,origin,destination,duration,price,distance,capacity,departure,tripDate,university,category,driverId}=req.body||{};if(!id||!origin||!destination||!duration||!Number.isFinite(Number(price))||!Number.isInteger(Number(capacity))||Number(capacity)<1||!departure||!tripDate)return res.status(400).json({message:'Complete all required trip details, including the trip date.'});await pool.query('INSERT INTO trips(id,origin,destination,duration,price,distance,capacity,departure_time,trip_date,university,destination_category,driver_id,is_public) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)',[id,origin,destination,duration,price,distance||'',capacity,departure,tripDate||null,university||null,category||'General destination',driverId||null]);await pool.query('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)',[req.user.id,'trip.created','trip',id]);if(driverId)await pool.query('INSERT INTO notifications(id,user_id,title,body,notification_type,related_id) VALUES(?,?,?,?,?,?)',[randomUUID(),driverId,'New trip assigned',`You have been assigned to trip ${id}: ${origin} to ${destination}.`,'trip',id]);res.status(201).json({message:'Trip created.'});}));
app.patch('/api/admin/trips/:id',auth,allow('admin'),asyncRoute(async(req,res)=>{const {tripDate,departure,capacity,price,university,category}=req.body||{};const [[before]]=await pool.query('SELECT driver_id FROM trips WHERE id=?',[req.params.id]);if(!before)return res.status(404).json({message:'Trip not found.'});const [r]=await pool.query('UPDATE trips SET trip_date=COALESCE(?,trip_date),departure_time=COALESCE(?,departure_time),capacity=COALESCE(?,capacity),price=COALESCE(?,price),university=COALESCE(?,university),destination_category=COALESCE(?,destination_category) WHERE id=?',[tripDate??null,departure??null,capacity??null,price??null,university??null,category??null,req.params.id]);if(r.affectedRows&&before.driver_id&&(tripDate!==undefined||departure!==undefined))await pool.query('INSERT INTO notifications(id,user_id,title,body,notification_type,related_id) VALUES(?,?,?,?,?,?)',[randomUUID(),before.driver_id,'Trip schedule updated',`Management updated the schedule for trip ${req.params.id}. Please review your timetable.`,'schedule',req.params.id]);res.json({message:'Trip updated.'});}));
app.post('/api/admin/trips/:id/cancel',auth,allow('admin'),asyncRoute(async(req,res)=>{const [[trip]]=await pool.query('SELECT driver_id FROM trips WHERE id=?',[req.params.id]);if(!trip)return res.status(404).json({message:'Trip not found.'});await pool.query("UPDATE trips SET driver_status='Cancelled',is_public=0 WHERE id=?",[req.params.id]);const recipients=new Set();if(trip.driver_id)recipients.add(trip.driver_id);const [passengers]=await pool.query("SELECT DISTINCT user_id FROM bookings WHERE trip_id=? AND status='Confirmed'",[req.params.id]);for(const p of passengers)recipients.add(p.user_id);for(const userId of recipients)await pool.query('INSERT INTO notifications(id,user_id,title,body,notification_type,related_id) VALUES(?,?,?,?,?,?)',[randomUUID(),userId,'Trip cancelled',`Trip ${req.params.id} has been cancelled by management.`,'schedule',req.params.id]);res.json({message:'Trip cancelled and affected users notified.'});}));
app.post('/api/admin/driver-accounts',auth,allow('admin'),asyncRoute(async(req,res)=>{const {fullName,email,password,phone=''}=req.body||{};if(!fullName?.trim()||!email?.trim()||!password||password.length<10)return res.status(400).json({message:'Enter driver name, email and a password of at least 10 characters.'});if(process.env.ADMIN_PASSWORD && password===process.env.ADMIN_PASSWORD)return res.status(400).json({message:'Use a different password; the administrator password is reserved.'});const normalized=email.trim().toLowerCase();if(normalized===String(process.env.ADMIN_EMAIL||'').trim().toLowerCase())return res.status(400).json({message:'This email is reserved for the administrator account.'});const [existing]=await pool.query('SELECT id FROM users WHERE email=?',[normalized]);if(existing.length)return res.status(409).json({message:'This email is already in use.'});const id=randomUUID(),hash=await bcrypt.hash(password,12);const conn=await pool.getConnection();try{await conn.beginTransaction();await conn.query("INSERT INTO users(id,full_name,email,phone,password_hash,role,user_type) VALUES(?,?,?,?,?,'driver','public_user')",[id,fullName.trim(),normalized,phone,hash]);await conn.query('INSERT INTO drivers(id,full_name,phone) VALUES(?,?,?)',[id,fullName.trim(),phone||null]);await conn.commit();}catch(error){await conn.rollback();throw error;}finally{conn.release();}await pool.query('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)',[req.user.id,'driver.account.created','driver',id]);res.status(201).json({id,message:'Driver login account created.'});}));

app.post('/api/admin/expenses',auth,allow('admin'),asyncRoute(async(req,res)=>{const {description,amount,expenseDate}=req.body||{};if(!description?.trim()||!Number.isFinite(Number(amount))||Number(amount)<=0||!expenseDate)return res.status(400).json({message:'Enter an expense description, positive amount and date.'});await pool.query('INSERT INTO expenses(id,description,amount,expense_date,created_by) VALUES(?,?,?,?,?)',[randomUUID(),description.trim(),amount,expenseDate,req.user.id]);res.status(201).json({message:'Expense recorded.'});}));
app.patch('/api/admin/investors/:id/access',auth,allow('admin'),asyncRoute(async(req,res)=>{const {status,financialAccess=false}=req.body||{};if(!['pending','approved','rejected'].includes(status))return res.status(400).json({message:'Invalid investor status.'});const [rows]=await pool.query("SELECT investor_type FROM users WHERE id=? AND role='investor'",[req.params.id]);if(!rows.length)return res.status(404).json({message:'Investor not found.'});if(financialAccess&&(status!=='approved'||rows[0].investor_type!=='money'))return res.status(400).json({message:'Financial access is available only to approved financial investors.'});await pool.query("UPDATE users SET investor_status=?,financial_access=? WHERE id=? AND role='investor'",[status,status==='approved'&&financialAccess?1:0,req.params.id]);res.json({message:'Investor permissions updated.'});}));

app.get('/api/investor/conversations',auth,allow('investor'),asyncRoute(async(req,res)=>{const [rows]=await pool.query(`SELECT c.id conversationId,u.full_name employeeName,(SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY created_at DESC LIMIT 1) lastMessage,(SELECT created_at FROM messages m WHERE m.conversation_id=c.id ORDER BY created_at DESC LIMIT 1) lastAt FROM conversations c JOIN users u ON u.id=c.participant_user_id WHERE c.conversation_type='investor' AND c.other_user_id=? ORDER BY lastAt DESC`,[req.user.id]);res.json({conversations:rows});}));
app.get('/api/investor/conversations/:id/messages',auth,allow('investor'),asyncRoute(async(req,res)=>{const [allowed]=await pool.query("SELECT id FROM conversations WHERE id=? AND conversation_type='investor' AND other_user_id=?",[req.params.id,req.user.id]);if(!allowed.length)return res.status(404).json({message:'Conversation not found.'});const [messages]=await pool.query('SELECT m.id,m.body,m.created_at createdAt,m.sender_user_id senderId,u.full_name senderName FROM messages m JOIN users u ON u.id=m.sender_user_id WHERE m.conversation_id=? ORDER BY m.created_at',[req.params.id]);res.json({messages});}));
app.post('/api/investor/conversations/:id/messages',auth,allow('investor'),asyncRoute(async(req,res)=>{const body=String(req.body.body||'').trim();if(!body||body.length>4000)return res.status(400).json({message:'Message must contain 1–4000 characters.'});const [allowed]=await pool.query("SELECT id FROM conversations WHERE id=? AND conversation_type='investor' AND other_user_id=?",[req.params.id,req.user.id]);if(!allowed.length)return res.status(404).json({message:'Conversation not found.'});const id=randomUUID();await pool.query('INSERT INTO messages(id,conversation_id,sender_user_id,body) VALUES(?,?,?,?)',[id,req.params.id,req.user.id,body]);res.status(201).json({id,message:'Message sent.'});}));
app.get('/api/investor/financial-report',auth,allow('investor'),asyncRoute(async(req,res)=>{if(req.user.investor_type!=='money'||!req.user.financial_access||req.user.investor_status!=='approved')return res.status(403).json({message:'Financial reports are available only to approved and authorized financial investors.'});const [[totals]]=await pool.query(`SELECT COALESCE(SUM(CASE WHEN payment_status='Paid' THEN total_price ELSE 0 END),0) revenue,(SELECT COALESCE(SUM(amount),0) FROM expenses) expenses,(SELECT COUNT(*) FROM expenses) expenseRecords FROM bookings`);const [monthly]=await pool.query(`SELECT DATE_FORMAT(created_at,'%Y-%m') month,COALESCE(SUM(CASE WHEN payment_status='Paid' THEN total_price ELSE 0 END),0) revenue FROM bookings WHERE created_at>=DATE_SUB(CURDATE(),INTERVAL 6 MONTH) GROUP BY month ORDER BY month`);res.json({revenue:Number(totals.revenue),expenses:Number(totals.expenses),netProfit:Number(totals.expenseRecords)>0?Number(totals.revenue)-Number(totals.expenses):null,monthly:monthly.map(x=>({...x,revenue:Number(x.revenue)}))});}));

app.patch('/api/admin/drivers/:id/approval', auth, allow('admin'), asyncRoute(async (req,res)=>{
  const {status}=req.body||{};
  if(!['pending','approved','rejected'].includes(status)) return res.status(400).json({message:'Choose pending, approved, or rejected.'});
  const [existing]=await pool.query('SELECT user_id FROM driver_profiles WHERE user_id=?',[req.params.id]);
  if(!existing.length) return res.status(404).json({message:'Driver application was not found.'});
  await pool.query('UPDATE driver_profiles SET approval_status=? WHERE user_id=?',[status,req.params.id]);
  await pool.query('INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES(?,?,?,?)',[req.user.id,'driver.application.'+status,'driver',req.params.id]);
  res.json({message:'Driver application status updated.'});
}));

app.get('/api/admin/overview', auth, allow('admin'), asyncRoute(async (_req, res) => {
  const [[usersCount]] = await pool.query(`SELECT COUNT(*) AS total,
    SUM(role='passenger' AND user_type='student') AS students,
    SUM(role='passenger' AND user_type='public_user') AS publicUsers,
    SUM(role='driver') AS driverAccounts, SUM(role='investor') AS investors
    FROM users`);
  const [users] = await pool.query(`SELECT u.id,u.full_name AS fullName,u.email,u.role,u.user_type AS userType,u.investor_type AS investorType,u.investor_status AS investorStatus,u.financial_access AS financialAccess,u.points,dp.has_own_vehicle AS hasOwnVehicle,dp.approval_status AS driverStatus FROM users u LEFT JOIN driver_profiles dp ON dp.user_id=u.id ORDER BY u.created_at DESC`);
  const [[driverCount]] = await pool.query('SELECT COUNT(*) AS total FROM drivers');
  const [bookings] = await pool.query('SELECT id,trip_id AS tripId,status,payment_status AS paymentStatus,total_price AS totalPrice,created_at AS createdAt FROM bookings ORDER BY created_at DESC');
  const [reviews] = await pool.query(`SELECT r.id,r.review_type AS type,r.score,r.comment,r.created_at createdAt,u.full_name userName,d.full_name driverName,CONCAT(t.origin,' → ',t.destination) tripName FROM reviews r LEFT JOIN users u ON u.id=r.user_id LEFT JOIN drivers d ON d.id=r.driver_id LEFT JOIN bookings b ON b.id=r.booking_id LEFT JOIN trips t ON t.id=b.trip_id ORDER BY r.created_at DESC`);
  const [[expenseStats]] = await pool.query('SELECT COALESCE(SUM(amount),0) AS totalExpenses,COUNT(*) AS expenseRecords FROM expenses');
  const [[bookingStats]] = await pool.query(`SELECT COUNT(*) AS total,
    SUM(status='Confirmed') AS confirmed, SUM(status='Completed') AS completed,
    SUM(status='Cancelled') AS cancelled,
    COALESCE(SUM(CASE WHEN payment_status='Paid' THEN total_price ELSE 0 END),0) AS paidRevenue
    FROM bookings`);
  const [monthlyRevenue] = await pool.query(`SELECT DATE_FORMAT(created_at,'%Y-%m') AS month,
    COUNT(*) AS bookings, COALESCE(SUM(CASE WHEN payment_status='Paid' THEN total_price ELSE 0 END),0) AS revenue
    FROM bookings WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 5 MONTH)
    GROUP BY DATE_FORMAT(created_at,'%Y-%m') ORDER BY month`);
  const [topTrips] = await pool.query(`SELECT t.id,t.origin,t.destination,COUNT(b.id) AS bookings
    FROM trips t LEFT JOIN bookings b ON b.trip_id=t.id AND b.status IN ('Confirmed','Completed')
    GROUP BY t.id,t.origin,t.destination ORDER BY bookings DESC,t.origin LIMIT 6`);
  const [[currentMonth]]=await pool.query(`SELECT COUNT(*) total,SUM(status='Cancelled') cancelled FROM bookings WHERE created_at>=DATE_FORMAT(CURDATE(),'%Y-%m-01')`);
  const [[previousMonth]]=await pool.query(`SELECT COUNT(*) total,SUM(status='Cancelled') cancelled FROM bookings WHERE created_at>=DATE_FORMAT(DATE_SUB(CURDATE(),INTERVAL 1 MONTH),'%Y-%m-01') AND created_at<DATE_FORMAT(CURDATE(),'%Y-%m-01')`);
  const totalBookings=Number(bookingStats.total||0), cancelled=Number(bookingStats.cancelled||0);
  const currentTotal=Number(currentMonth.total||0),previousTotal=Number(previousMonth.total||0),currentCancel=Number(currentMonth.cancelled||0),previousCancel=Number(previousMonth.cancelled||0);

  res.json({
    users, usersCount:Number(usersCount.total), bookings, ratings:reviews, reviews,
    summary:{students:Number(usersCount.students||0),publicUsers:Number(usersCount.publicUsers||0),drivers:Number(usersCount.driverAccounts||0),driversWithBus:Number((await pool.query("SELECT COUNT(*) total FROM driver_profiles WHERE has_own_vehicle=1"))[0][0].total||0),driversWithoutBus:Number((await pool.query("SELECT COUNT(*) total FROM driver_profiles WHERE has_own_vehicle=0"))[0][0].total||0),investors:Number(usersCount.investors||0),financialInvestors:Number((await pool.query("SELECT COUNT(*) total FROM users WHERE role='investor' AND investor_type='money'"))[0][0].total||0),vehicleInvestors:Number((await pool.query("SELECT COUNT(*) total FROM users WHERE role='investor' AND investor_type='bus'"))[0][0].total||0),totalBookings,confirmed:Number(bookingStats.confirmed||0),completed:Number(bookingStats.completed||0),cancelled,paidRevenue:Number(bookingStats.paidRevenue||0),cancellationRate:totalBookings?Number((cancelled/totalBookings*100).toFixed(1)):0,totalExpenses:Number(expenseStats.totalExpenses||0),netProfit:Number(expenseStats.expenseRecords)>0?Number(bookingStats.paidRevenue||0)-Number(expenseStats.totalExpenses||0):null,currentMonthBookings:currentTotal,previousMonthBookings:previousTotal,bookingChangePercent:previousTotal?Number(((currentTotal-previousTotal)/previousTotal*100).toFixed(1)):null,currentMonthCancellationRate:currentTotal?Number((currentCancel/currentTotal*100).toFixed(1)):0,previousMonthCancellationRate:previousTotal?Number((previousCancel/previousTotal*100).toFixed(1)):0,cancellationRateChange:previousTotal?Number(((currentTotal?currentCancel/currentTotal*100:0)-(previousCancel/previousTotal*100)).toFixed(1)):null},
    monthlyRevenue:monthlyRevenue.map(x=>({month:x.month,bookings:Number(x.bookings),revenue:Number(x.revenue)})),topTrips:topTrips.map(x=>({...x,bookings:Number(x.bookings)}))
  });
}));

app.use((err, req, res, _next) => {
  console.error('🔴 API ERROR:', { method:req.method, path:req.originalUrl, code:err.code, message:err.sqlMessage || err.message });
    console.error('FULL ERROR:', err);
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) return res.status(400).json({ message:'The submitted form data is not valid JSON. Please refresh the page and try again.' });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message:'This email, phone, vehicle plate, or review is already registered.' });
  if (['ECONNREFUSED','ER_BAD_DB_ERROR','ER_ACCESS_DENIED_ERROR'].includes(err.code)) {
    return res.status(503).json({ message:'Cannot connect to MySQL. Check server/.env and make sure MySQL is running and the rama_ride database has been created.' });
  }
  if (['ER_NO_SUCH_TABLE','ER_BAD_FIELD_ERROR'].includes(err.code)) {
    return res.status(503).json({ message:'The RAMA Ride database is missing a required table or column. Apply the SQL migrations in server/sql/migrations, especially 2026_12_05_investor_profiles.sql and 2026_12_05_driver_module.sql, then restart the backend.' });
  }
  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json({ message:'The uploaded files are too large. Reduce the file sizes and try again.' });
  }
  if (err.code === 'ER_DATA_TOO_LONG' || err.code === 'ER_TRUNCATED_WRONG_VALUE') {
    return res.status(400).json({ message:'One of the submitted fields or uploaded files is too large or has an invalid format. Check the file size and form values.' });
  }
  res.status(500).json({ message:'Unexpected server error. The backend terminal contains the exact error.' });
});

async function scheduleTripReminders() {
  const [rows] = await pool.query(`SELECT t.id tripId,t.driver_id driverId,b.user_id userId
    FROM trips t LEFT JOIN bookings b ON b.trip_id=t.id AND b.status='Confirmed'
    WHERE t.trip_date IS NOT NULL AND t.driver_status='Upcoming'
    AND STR_TO_DATE(CONCAT(DATE_FORMAT(t.trip_date,'%Y-%m-%d'),' ',t.departure_time),'%Y-%m-%d %h:%i %p')
      BETWEEN NOW() AND DATE_ADD(NOW(),INTERVAL 1 HOUR)`);
  for (const row of rows) {
    const recipients = new Set([row.driverId,row.userId].filter(Boolean));
    for (const userId of recipients) {
      await pool.query(`INSERT IGNORE INTO notifications(id,user_id,title,body,notification_type,related_id,scheduled_key)
        VALUES(?,?,?,?,?,?,?)`,[randomUUID(),userId,'Upcoming trip reminder',`Trip ${row.tripId} is scheduled to depart within the next hour.`,'trip',row.tripId,`driver-trip-reminder:${row.tripId}`]);
    }
  }
}
pool.query('SELECT 1').then(seed).then(verifyRegistrationSchema).then(() => app.listen(PORT, () => {
  console.log(`RAMA Ride API running at http://localhost:${PORT} (MySQL connected)`);
  scheduleTripReminders().catch(error=>console.error('Trip reminder check failed:',error.message));
  setInterval(()=>scheduleTripReminders().catch(error=>console.error('Trip reminder check failed:',error.message)),5*60*1000);
})).catch(error => {
  console.error('Database connection failed:', error.message);
  process.exit(1);
});