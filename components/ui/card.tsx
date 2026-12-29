import { ReactNode, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type CardPadding = "none" | "sm" | "md" | "lg";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padding?: CardPadding;
  hover?: boolean;
}

interface CardHeaderProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}

interface CardBodyProps extends HTMLAttributes<HTMLDivElement> {
  padding?: CardPadding;
}

interface CardFooterProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

const paddingStyles: Record<CardPadding, string> = {
  none: "",
  sm: "p-4",
  md: "p-5",
  lg: "p-6",
};

export function Card({ children, padding = "md", hover = false, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "border-b border-border transition-colors duration-200",
        paddingStyles[padding],
        hover && "hover:bg-accent/60",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, actions, className, children }: CardHeaderProps) {
  if (children) {
    return (
      <div className={cn("flex items-center justify-between gap-4 pb-4 border-b border-border", className)}>
        {children}
      </div>
    );
  }

  return (
    <div className={cn("flex items-center justify-between gap-4 pb-4 border-b border-border", className)}>
      <div className="min-w-0 flex-1">
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
    </div>
  );
}

export function CardBody({ children, padding = "none", className, ...props }: CardBodyProps) {
  return (
    <div className={cn(padding !== "none" && paddingStyles[padding], className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className, ...props }: CardFooterProps) {
  return (
    <div className={cn("pt-4 mt-4 border-t border-border", className)} {...props}>
      {children}
    </div>
  );
}
