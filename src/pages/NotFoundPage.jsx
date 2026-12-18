import { Link } from 'react-router-dom';
import Card from '../components/common/Card.jsx';
import Button from '../components/common/Button.jsx';

export default function NotFoundPage() {
  return (
    <Card className="text-center">
      <h1 className="text-2xl font-bold text-[#0b1f3a]">Page Not Found</h1>
      <p className="mt-2 text-slate-600">The requested route does not exist.</p>
      <div className="mt-4">
        <Link to="/">
          <Button>Go Home</Button>
        </Link>
      </div>
    </Card>
  );
}
