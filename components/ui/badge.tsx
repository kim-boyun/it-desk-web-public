import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary: "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive: "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline: "border-border bg-input/30 text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost: "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
        // Colored pill variants — kept from the app's existing status-badge pattern (used across
        // ticket lists for 대기/진행/완료/사업검토 etc.), since it's a clearer at-a-glance status scan
        // than a flat text label. Colors resolve via the app's own CSS variables in app/globals.css
        // (neutral base + blue theme) plus the shadcn status hues.
        neutral: "bg-muted text-muted-foreground border-border",
        primary: "bg-primary/10 text-[var(--color-primary-700)] dark:text-primary border-primary/20",
        success: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400",
        warning: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-400",
        danger: "bg-destructive/10 text-destructive border-destructive/20",
        info: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-400",
      },
      size: {
        sm: "h-5 px-2 py-0.5 text-xs",
        md: "h-6 px-2.5 py-1 text-sm",
        lg: "h-7 px-3 py-1.5 text-sm",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const dotColors: Record<string, string> = {
  neutral: "bg-muted-foreground",
  primary: "bg-[var(--color-primary-600)] dark:bg-primary",
  success: "bg-emerald-600",
  warning: "bg-amber-600",
  danger: "bg-destructive",
  info: "bg-sky-600",
}

type PillVariant = keyof typeof dotColors

function Badge({
  className,
  variant = "default",
  size,
  dot = false,
  render,
  children,
  ...props
}: useRender.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    /** Only meaningful for the colored pill variants (neutral/primary/success/warning/danger/info). */
    dot?: boolean
  }) {
  const isPill = variant && variant in dotColors

  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant, size: size ?? "sm" }), className),
      },
      {
        children: (
          <>
            {dot && isPill && (
              <span className={cn("h-1.5 w-1.5 rounded-full", dotColors[variant as PillVariant])} />
            )}
            {children}
          </>
        ),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
