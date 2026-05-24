export function MessageSkeleton() {
  return (
    <div className="space-y-3 px-4 py-6 md:px-8">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={`flex ${i % 2 ? "justify-end" : "justify-start"}`}>
          <div className="space-y-2">
            <div className="skeleton h-4 w-40" />
            <div className="skeleton h-12 w-64" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ContactSkeleton() {
  return (
    <div className="space-y-2 px-2">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3 p-2.5">
          <div className="skeleton h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3 w-2/3" />
            <div className="skeleton h-2.5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
