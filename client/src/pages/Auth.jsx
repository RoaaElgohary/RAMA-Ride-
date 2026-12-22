import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { DriverRegistration } from './Driver';

const universities = [
'Alexandria University','Ain Shams University','Al-Azhar University','Assiut University','Aswan University','Banha University','Beni-Suef University','Cairo University','Damietta University','Damanhour University','Fayoum University','Helwan University','Kafr El-Sheikh University','Luxor University','Mansoura University','Menoufia University','Minia University','New Valley University','Port Said University','Sadat City University','Sohag University','South Valley University','Suez Canal University','Suez University','Tanta University','Zagazig University',
'October 6 University','Ahram Canadian University','Alexandria National University','Alamein International University','Arab Academy for Science, Technology and Maritime Transport','Badr University in Cairo','Badr University in Assiut','Beni-Suef National University','Cairo University - National Branch','Delta University for Science and Technology','Egyptian Chinese University','Egyptian E-Learning University','European Universities in Egypt','Future University in Egypt','Galala University','German International University','German University in Cairo','Giza University','Horus University','King Salman International University','Knowledge University','Mansoura National University','Matai University','Misr International University','Misr University for Science and Technology','Nile University','New Giza University','Pharos University','Prince Edward Island University - Egypt Campus','The British University in Egypt','The Egyptian Russian University','The American University in Cairo','University of East London - Egypt Branch','University of Hertfordshire - Egypt Branch','University of Canada in Egypt','University of Sadat City','Zewail City of Science and Technology'
];
const initial = { userType:'student', investorType:'money', fullName:'', email:'', phone:'', university:'', password:'', confirmPassword:'' };
const emptyVehicle = () => ({brand:'',model:'',vehicleType:'',manufactureYear:'',plateNumber:'',seats:'',licenseStart:'',licenseEnd:'',photo:''});
const fileAsDataUrl = file => new Promise((resolve,reject) => { const reader=new FileReader(); reader.onload=()=>resolve(reader.result); reader.onerror=reject; reader.readAsDataURL(file); });

export function AccessChoice(){
 return <section className="access-choice page-space">
  <div className="access-choice-heading"><span className="eyebrow">WELCOME TO RAMA RIDE</span><h1>How would you like to continue?</h1><p>Choose the type of account you want to access.</p></div>
  <div className="access-choice-grid">
   <Link className="access-choice-card" to="/login?type=passenger"><span className="access-choice-icon"><i className="bi bi-person-fill"/></span><h2>I'm a User</h2><p>Book trips as a student or public user.</p><span>Continue <i className="bi bi-arrow-right"/></span></Link>
   <div className="access-choice-card access-team-card"><span className="access-choice-icon"><i className="bi bi-people-fill"/></span><h2>I'm part of the project</h2><p>Choose your project account to continue.</p><div className="access-team-links"><Link to="/login?type=investor">Investor sign in</Link><Link to="/login?type=driver">Driver sign in</Link></div></div>
  </div>
  <div className="access-admin-link">Administrator? <Link to="/admin-login">Admin sign in</Link> <span>·</span> New user? <Link to="/register">Create an account</Link></div>
 </section>;
}

export default function Auth({ register=false, admin=false }) {
 const { signIn, adminSignIn, signUp }=useAuth(), nav=useNavigate(), loc=useLocation();
 const accountType = admin ? 'admin' : new URLSearchParams(loc.search).get('type') || 'passenger';
 const [form,setForm]=useState(()=>({...initial,userType:new URLSearchParams(loc.search).get('type')||'student'})),[error,setError]=useState(''),[busy,setBusy]=useState(false),[showPassword,setShowPassword]=useState(false),[showConfirmPassword,setShowConfirmPassword]=useState(false);
 const [investor,setInvestor]=useState({city:'',nationalId:'',cvFile:'',companyName:'',companyLocation:'',investmentAmount:'',proposedProfitShare:'',investmentType:'',investmentDuration:'',investmentExperience:'',vehicles:[emptyVehicle()]});
 const updateInvestor=(k,v)=>setInvestor(old=>({...old,[k]:v}));
 const updateVehicle=(index,k,v)=>setInvestor(old=>({...old,vehicles:old.vehicles.map((item,i)=>i===index?{...item,[k]:v}:item)}));
 const update=(k,v)=>setForm(old=>({...old,[k]:v}));
 if(register && form.userType==='driver') return <DriverRegistration onBack={()=>update('userType','student')}/>;
 const submit=async e=>{e.preventDefault();setError('');setBusy(true);try{
  if(register && form.password!==form.confirmPassword) throw new Error('Password and confirmation do not match.');
  if(register && form.userType==='student' && !form.university) throw new Error('Please choose your university.');
  if(register && form.userType==='investor' && !form.investorType) throw new Error('Please choose your investor category.');
  const payload={...form};
  if(register && form.userType==='investor') payload.investor=investor;
  const user=register?await signUp(payload):admin?await adminSignIn({email:form.email,password:form.password}):await signIn({email:form.email,password:form.password,accountType});
  window.dispatchEvent(new CustomEvent('rama:flash',{detail:{type:'success',message:register?'Your account has been created successfully.':'Welcome back. You are signed in.'}}));
  nav(user.role==='admin'?'/admin':user.role==='investor'?'/investor':user.role==='driver'?'/driver':loc.state?.from||'/');
 }catch(err){
  const message=err.code==='ERR_NETWORK'?'Cannot connect to RAMA Ride server. Start the backend and check VITE_API_URL.':(err.response?.data?.message||err.message||'Unable to complete your request.');
  setError(message);window.dispatchEvent(new CustomEvent('rama:flash',{detail:{type:'error',message}}));
 }finally{setBusy(false)}};
 const typeLabels={passenger:'User account',investor:'Investor account',driver:'Driver account',admin:'Administrator'};
 const title=admin?'Administrator sign in':register?'Create your account':'Sign in';
 return <section className="auth-layout auth-layout-updated"><div className="auth-art"><span className="hero-kicker">WELCOME TO RAMA RIDE</span><h1>{register?'Your journey begins with the right account.':admin?'Administrator access, kept separate and secure.':'A smoother journey starts here.'}</h1><p>{admin?'Use the administrator email and password configured by the project owner.':'Thoughtful transport for students and the wider community across Egypt.'}</p><div className="auth-art-card"><i className="bi bi-bus-front-fill"/><span>More than a ride.<br/><strong>A smoother routine.</strong></span></div></div><div className="auth-form-wrap"><form className="auth-form auth-form-wide" onSubmit={submit}><span className="eyebrow">{admin?'ADMIN SIGN IN':register?'CREATE YOUR ACCOUNT':'SECURE ACCOUNT ACCESS'}</span><h2>{title}</h2><p>{register?'Choose the account that describes how you use RAMA Ride.':`Sign in to your ${typeLabels[accountType]||'account'} using your assigned credentials.`}</p>{error&&<div className="alert alert-danger" role="alert">{error}</div>}
 {register&&<><label>Account type<select className="form-select" value={form.userType} onChange={e=>update('userType',e.target.value)}><option value="student">Student</option><option value="public_user">Public User</option><option value="investor">Investor</option><option value="driver">Driver</option></select></label><label>Full name<input className="form-control" value={form.fullName} onChange={e=>update('fullName',e.target.value)} required placeholder="Your full name"/></label><label>Phone number<input className="form-control" value={form.phone} onChange={e=>update('phone',e.target.value)} required placeholder="01xxxxxxxxx"/></label>{form.userType==='student'&&<label>University<select className="form-select" value={form.university} onChange={e=>update('university',e.target.value)} required><option value="">Choose your university</option>{universities.map(u=><option key={u} value={u}>{u}</option>)}</select></label>}{form.userType==='investor'&&<label>Investor category<select className="form-select" value={form.investorType} onChange={e=>update('investorType',e.target.value)} required><option value="money">Financial Investor</option><option value="bus">Vehicle / Bus Owner Investor</option></select></label>}
 {form.userType==='investor'&&<div className="investor-registration-fields">
  <h3>Investor details</h3>
  <label>City / Governorate<input className="form-control" value={investor.city} onChange={e=>updateInvestor('city',e.target.value)} required/></label>
  <label>National ID<input className="form-control" value={investor.nationalId} onChange={e=>updateInvestor('nationalId',e.target.value)} required maxLength="20"/></label>
  <label>CV (PDF)<input className="form-control" type="file" accept=".pdf,application/pdf" required onChange={async e=>{const f=e.target.files?.[0];if(f){if(f.size>2500000){setError('CV must be 2.5 MB or smaller.');e.target.value='';return;}updateInvestor('cvFile',await fileAsDataUrl(f));}}}/></label>
  {form.investorType==='money'?<>
   <h3>Financial investment</h3>
   <label>Company name<input className="form-control" value={investor.companyName} onChange={e=>updateInvestor('companyName',e.target.value)} required/></label>
   <label>Company location<input className="form-control" value={investor.companyLocation} onChange={e=>updateInvestor('companyLocation',e.target.value)} required/></label>
   <label>Investment amount (EGP)<input className="form-control" type="number" min="1" value={investor.investmentAmount} onChange={e=>updateInvestor('investmentAmount',e.target.value)} required/></label>
   <label>Investment type<select className="form-select" value={investor.investmentType} onChange={e=>updateInvestor('investmentType',e.target.value)} required><option value="">Choose type</option><option value="project_share">Project share</option><option value="funding">Funding</option><option value="other">Other (details in experience)</option></select></label>
   <label>Investment duration<input className="form-control" value={investor.investmentDuration} onChange={e=>updateInvestor('investmentDuration',e.target.value)} placeholder="e.g. 3 years" required/></label>
   <label>Investment experience<textarea className="form-control" value={investor.investmentExperience} onChange={e=>updateInvestor('investmentExperience',e.target.value)} rows="2"/></label>
   <label>Proposed profit share (%)<input className="form-control" type="number" min="0" max="100" step="0.01" value={investor.proposedProfitShare} onChange={e=>updateInvestor('proposedProfitShare',e.target.value)} required/></label>
  </>:<>
   <h3>Vehicles / buses</h3>
   {investor.vehicles.map((v,i)=><div className="investor-vehicle-form" key={i}>
    <h4>Vehicle {i+1}</h4>
    <label>Brand<input className="form-control" value={v.brand} onChange={e=>updateVehicle(i,'brand',e.target.value)} required/></label>
    <label>Model<input className="form-control" value={v.model} onChange={e=>updateVehicle(i,'model',e.target.value)} required/></label>
    <label>Vehicle type<select className="form-select" value={v.vehicleType} onChange={e=>updateVehicle(i,'vehicleType',e.target.value)} required><option value="">Choose type</option><option>Bus</option><option>Mini Bus</option><option>Coach</option><option>Car</option></select></label>
    <label>Manufacturing year<input className="form-control" type="number" min="1980" max={new Date().getFullYear()+1} value={v.manufactureYear} onChange={e=>updateVehicle(i,'manufactureYear',e.target.value)} required/></label>
    <label>Plate number (letters and numbers)<input className="form-control" value={v.plateNumber} onChange={e=>updateVehicle(i,'plateNumber',e.target.value)} required/></label>
    <label>Number of seats<input className="form-control" type="number" min="1" value={v.seats} onChange={e=>updateVehicle(i,'seats',e.target.value)} required/></label>
    <label>License start date<input className="form-control" type="date" value={v.licenseStart} onChange={e=>updateVehicle(i,'licenseStart',e.target.value)} required/></label>
    <label>License expiry date<input className="form-control" type="date" min={v.licenseStart||undefined} value={v.licenseEnd} onChange={e=>updateVehicle(i,'licenseEnd',e.target.value)} required/></label>
    <label>Vehicle photo<input className="form-control" type="file" accept="image/*" required onChange={async e=>{const f=e.target.files?.[0];if(f){if(f.size>1800000){setError('Vehicle photo must be 1.8 MB or smaller.');e.target.value='';return;}updateVehicle(i,'photo',await fileAsDataUrl(f));}}}/></label>
    {investor.vehicles.length>1&&<button type="button" className="btn btn-outline-brand" onClick={()=>setInvestor(old=>({...old,vehicles:old.vehicles.filter((_,j)=>j!==i)}))}>Remove vehicle</button>}
   </div>)}
   <button type="button" className="btn btn-outline-brand" onClick={()=>setInvestor(old=>({...old,vehicles:[...old.vehicles,emptyVehicle()]}))}>+ Add another vehicle</button>
   <label>Investment experience<textarea className="form-control" value={investor.investmentExperience} onChange={e=>updateInvestor('investmentExperience',e.target.value)} rows="2"/></label>
  </>}
 </div>}</>}
 <label>Email address<input className="form-control" type="email" value={form.email} onChange={e=>update('email',e.target.value)} required placeholder={admin?"admin@yourdomain.com":"you@example.com"}/></label><label>Password<div className="password-toggle-wrap"><input className="form-control" type={showPassword?'text':'password'} value={form.password} onChange={e=>update('password',e.target.value)} required minLength="8" placeholder="At least 8 characters" autoComplete={register?'new-password':'current-password'}/><button type="button" className="password-toggle-btn" aria-label={showPassword?'Hide password':'Show password'} onClick={()=>setShowPassword(v=>!v)}><i className={`bi bi-${showPassword?'eye-slash':'eye'}`}/></button></div></label>{register&&<label>Confirm password<div className="password-toggle-wrap"><input className="form-control" type={showConfirmPassword?'text':'password'} value={form.confirmPassword} onChange={e=>update('confirmPassword',e.target.value)} required minLength="8" placeholder="Re-enter your password" autoComplete="new-password"/><button type="button" className="password-toggle-btn" aria-label={showConfirmPassword?'Hide password':'Show password'} onClick={()=>setShowConfirmPassword(v=>!v)}><i className={`bi bi-${showConfirmPassword?'eye-slash':'eye'}`}/></button></div></label>}
 <button className="btn btn-brand w-100 auth-submit" disabled={busy}>{busy?'Please wait…':register?'Create account':'Sign in'} <i className="bi bi-arrow-right"/></button><div className="auth-switch">{register?'Already have an account?':'Need a different account type?'} <Link to="/access">{register?'Sign in':'Choose account type'}</Link></div>{!register&&!admin&&<div className="demo-hint"><Link to="/admin-login">Admin sign in</Link></div>}{admin&&<div className="auth-switch"><Link to="/access">Back to account selection</Link></div>}</form></div></section>;
}
