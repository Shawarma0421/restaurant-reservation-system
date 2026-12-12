import RegistrationsCard from './RegistrationsCard';

// System administrator · Restaurants
export default function RestaurantsPage() {
  return (
    <div className="stack-lg">
      <div>
        <h1 className="ops-title">Restaurants</h1>
        <p className="lead">Register restaurants and branches, approve new listings and control what customers can book.</p>
      </div>
      <RegistrationsCard />
    </div>
  );
}