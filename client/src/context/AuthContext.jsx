import {createContext,useContext,useEffect,useState} from 'react';
import api from '../services/api';
const AuthContext=createContext(null);
export function AuthProvider({children}){
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
 useEffect(()=>{if(localStorage.getItem('rama_token'))api.get('/auth/me').then(r=>setUser(r.data.user)).catch(()=>localStorage.removeItem('rama_token')).finally(()=>setLoading(false));else setLoading(false);},[]);
 const signIn=async data=>{const {data:result}=await api.post('/auth/login',data);localStorage.setItem('rama_token',result.token);setUser(result.user);return result.user;};
 const adminSignIn=async data=>{const {data:result}=await api.post('/admin/login',data);localStorage.setItem('rama_token',result.token);setUser(result.user);return result.user;};
 const signUp=async data=>{const {data:result}=await api.post('/auth/register',data);localStorage.setItem('rama_token',result.token);setUser(result.user);return result.user;};
 const updateUser=updated=>setUser(old=>({...old,...updated}));
 const signOut=()=>{localStorage.removeItem('rama_token');setUser(null);};
 return <AuthContext.Provider value={{user,loading,signIn,adminSignIn,signUp,signOut,updateUser}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
