import {BrowserRouter,Routes,Route,Navigate} from 'react-router-dom';
import {AuthProvider,useAuth} from './context/AuthContext';
import {Layout,Protected} from './components/Layout';
import Home from './pages/Home'; import Auth, {AccessChoice} from './pages/Auth'; import Booking from './pages/Booking'; import Bookings from './pages/Bookings'; import Profile from './pages/Profile'; import Ratings from './pages/Ratings'; import Ticket from './pages/Ticket';
import {AdminDashboard,InvestorDashboard} from './pages/Dashboards';
import AdminOperations from './pages/AdminOperations';
import DriverWorkspace from './pages/Driver';
function RoleHome(){const {user}=useAuth();return user?.role==='admin'?<Navigate to="/admin"/>:user?.role==='investor'?<Navigate to="/investor"/>:user?.role==='driver'?<Navigate to="/driver"/>:<Home/>}
function AppRoutes(){return <Layout><Routes>
 <Route path="/" element={<RoleHome/>}/><Route path="/access" element={<AccessChoice/>}/><Route path="/login" element={<Auth/>}/><Route path="/admin-login" element={<Auth admin/>}/><Route path="/register" element={<Auth register/>}/>
 <Route path="/book/:id" element={<Protected roles={['passenger']}><Booking/></Protected>}/><Route path="/bookings" element={<Protected roles={['passenger']}><Bookings/></Protected>}/>
 <Route path="/ticket/:id" element={<Protected roles={['passenger','admin']}><Ticket/></Protected>}/><Route path="/profile" element={<Protected><Profile/></Protected>}/><Route path="/reviews" element={<Protected roles={['passenger']}><Ratings/></Protected>}/><Route path="/ratings" element={<Navigate to="/reviews" replace/>}/>
 <Route path="/investor" element={<Protected roles={['investor']}><InvestorDashboard/></Protected>}/><Route path="/driver/register" element={<Navigate to="/register?type=driver" replace/>}/><Route path="/driver/*" element={<Protected roles={['driver']}><DriverWorkspace/></Protected>}/><Route path="/admin" element={<Protected roles={['admin']}><AdminDashboard/></Protected>}/><Route path="/admin/operations" element={<Protected roles={['admin']}><AdminOperations/></Protected>}/><Route path="*" element={<Navigate to="/" replace/>}/>
 </Routes></Layout>}
export default function App(){return <BrowserRouter><AuthProvider><AppRoutes/></AuthProvider></BrowserRouter>}
