import axios from 'axios';
const defaultApiHost = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';
const api = axios.create({baseURL: import.meta.env.VITE_API_URL || `http://${defaultApiHost}:5000/api`, timeout: 15000});
api.interceptors.request.use(config=>{const token=localStorage.getItem('rama_token');if(token)config.headers.Authorization=`Bearer ${token}`;return config;});
api.interceptors.response.use(response=>{
 if(['post','patch','put','delete'].includes(String(response.config?.method||'').toLowerCase()) && response.data?.message && typeof window!=='undefined') {
  window.dispatchEvent(new CustomEvent('rama:flash',{detail:{type:'success',message:response.data.message}}));
 }
 return response;
},error=>{
 if(error.code==='ERR_NETWORK' && typeof window!=='undefined') {
  window.dispatchEvent(new CustomEvent('rama:flash',{detail:{type:'error',message:'Network error: the RAMA Ride API is unreachable. Start the server on port 5000 and check your API URL.'}}));
 }
 return Promise.reject(error);
});
export default api;
