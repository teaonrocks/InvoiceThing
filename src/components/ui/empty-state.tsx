import { cn } from "@/lib/utils"

export function EmptyState({
  message = "No results.",
  description,
  className,
}: {
  message?: string
  description?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex min-h-24 flex-col items-center justify-center gap-1 text-center text-sm text-muted-foreground",
        className
      )}
    >
      <p className={cn(description && "text-base font-semibold text-foreground")}>
        {message}
      </p>
      {description ? <p>{description}</p> : null}
    </div>
  )
}
