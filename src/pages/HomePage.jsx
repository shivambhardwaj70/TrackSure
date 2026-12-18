import { Link } from 'react-router-dom';
import Card from '../components/common/Card.jsx';
import Button from '../components/common/Button.jsx';

export default function HomePage() {
  return (
    <Card>
      <h1 className="text-2xl font-bold text-[#0b1f3a]">Fog Mode</h1>
      <p className="mt-2 text-slate-600">
        Smart Train Connection Assistant — project foundation ready.
      </p>
      <div className="mt-4">
        <Link to="/plan">
          <Button>Plan Journey</Button>
        </Link>
      </div>
    </Card>
  );
}
