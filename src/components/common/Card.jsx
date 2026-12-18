export default function Card({ children, className = '', hover = false, padding = 'p-6' }) {
  return (
    <div
      className={`surface-card ${padding} ${
        hover ? 'hover:border-slate-300 hover:shadow-md' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
