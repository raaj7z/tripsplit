"use client";

import { Share2, Copy } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useToast } from "@/components/providers";

export function ShareButton({
  title,
  text,
  url,
  label = "Share",
  variant = "outline",
  size = "sm",
  className,
}: {
  title: string;
  text: string;
  url?: string;
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const { toast } = useToast();

  async function handleShare() {
    const shareUrl = url ?? (typeof window !== "undefined" ? window.location.href : "");
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text, url: shareUrl });
        return;
      } catch {
        // User cancelled or unsupported — fall back to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}${shareUrl ? `\n${shareUrl}` : ""}`);
      toast("Copied share link to clipboard", "success");
    } catch {
      toast("Could not copy link", "error");
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleShare}
      className={className}
    >
      {typeof navigator !== "undefined" && "share" in navigator ? (
        <Share2 className="h-3.5 w-3.5" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {label}
    </Button>
  );
}
