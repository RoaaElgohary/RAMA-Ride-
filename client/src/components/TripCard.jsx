import {useNavigate} from 'react-router-dom';
export default function TripCard({trip}){const navigate=useNavigate();return <article className="trip-card">
 <div className="trip-top"><span className="eyebrow"><i className="bi bi-geo-alt"/> {trip.destinationCategory || 'PUBLIC ROUTE'}</span><span className={trip.availableSeats>0?'seat-pill':'seat-pill full'}>{trip.availableSeats} seats left</span></div>
 <div className="route-line"><div><strong>{trip.from}</strong><small>Departure</small></div><div className="route-track"><i className="bi bi-bus-front-fill"/><span/></div><div className="destination"><strong>{trip.to}</strong><small>Destination</small></div></div>
 <div className="trip-meta"><span><i className="bi bi-clock"/> {trip.departure}</span><span><i className="bi bi-hourglass-split"/> {trip.duration}</span><span><i className="bi bi-signpost"/> {trip.distance}</span></div>
 <div className="trip-bottom"><div><small>Starting from</small><strong className="price">{trip.price} <small>EGP</small></strong></div><button className="btn btn-brand" disabled={!trip.availableSeats} onClick={()=>navigate(`/book/${trip.id}`)}>{trip.availableSeats?'Book a seat':'Fully booked'} <i className="bi bi-arrow-up-right"/></button></div>
 </article>}
