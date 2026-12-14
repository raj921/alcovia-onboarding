export const PageHead = ({ title, children, action }: { title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div className="flex max-w-2xl flex-col gap-1">
      <h1 className="font-heading text-2xl font-semibold">{title}</h1>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
    </div>
    {action}
  </div>
)
