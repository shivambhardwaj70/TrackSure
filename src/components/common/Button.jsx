export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}) {
  const variants = {
    primary:
      'bg-[#0b1f3a] text-white shadow-sm hover:bg-[#102a4e] focus-visible:ring-[#0b1f3a]/30',
    accent:
      'bg-blue-600 text-white shadow-sm hover:bg-blue-700 focus-visible:ring-blue-600/30',
    secondary:
      'border border-slate-300 bg-white text-[#0b1f3a] shadow-sm hover:border-slate-400 hover:bg-slate-50 focus-visible:ring-slate-400/30',
    ghost:
      'text-slate-700 hover:bg-slate-100 hover:text-[#0b1f3a] focus-visible:ring-slate-400/30',
    danger:
      'bg-red-600 text-white shadow-sm hover:bg-red-700 focus-visible:ring-red-600/30',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant] ?? variants.primary} ${sizes[size] ?? sizes.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
