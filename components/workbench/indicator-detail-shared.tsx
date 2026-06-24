import { cn } from "@/lib/utils";

export function ScrollRegion({
  children,
  maxHeight = "max-h-80",
  className,
}: {
  children: React.ReactNode;
  maxHeight?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        maxHeight,
        "overflow-y-auto overscroll-contain",
        "[scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20",
        className
      )}
    >
      {children}
    </div>
  );
}

export function EmptyTab({ message }: { message: string }) {
  return (
    <p className="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-[14px] text-[#D6D8D8]/60">
      {message}
    </p>
  );
}
