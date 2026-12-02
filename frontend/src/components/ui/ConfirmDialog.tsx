"use client";

import React, { useEffect, useRef, useId, useCallback, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: ReactNode;
  confirmText?: string;
  cancelText?: string;
  hideCancel?: boolean;
  variant?: "primary" | "destructive";
  isLoading?: boolean;
  compactHeader?: boolean;
  /** Tách nội dung dưới tiêu đề để form dùng trọn chiều rộng hộp thoại. */
  layout?: "inline" | "stacked";
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmText = "Xác nhận",
  cancelText = "Hủy bỏ",
  hideCancel = false,
  variant = "primary",
  isLoading = false,
  compactHeader = false,
  layout = "inline",
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Giữ callback mới nhất mà không đăng ký lại sự kiện khi màn hình render.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const handleClose = useCallback(() => {
    if (!isLoading) {
      onCloseRef.current();
    }
  }, [isLoading]);

  useEffect(() => {
    if (!isOpen) return;

    // Lưu lại giá trị overflow cũ để khôi phục khi đóng
    const previousOverflow = document.body.style.overflow;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape" && !isLoading) {
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "a[href], button, input, select, textarea, [tabindex], [contenteditable='true']"
        )
      ).filter((element) =>
        element.tabIndex >= 0 &&
        !element.matches(":disabled") &&
        !element.closest("[hidden], [inert]") &&
        element.getClientRects().length > 0 &&
        window.getComputedStyle(element).visibility !== "hidden"
      ).sort((a, b) =>
        (a.tabIndex > 0 ? a.tabIndex : Infinity) -
        (b.tabIndex > 0 ? b.tabIndex : Infinity)
      );
      const first = focusable[0];
      const last = focusable.at(-1);
      const active = document.activeElement;

      // Khi đang gửi, các nút bị khóa nên giữ focus ở hộp thoại để Tab không thoát ra trang.
      if (!first || !last) {
        e.preventDefault();
        dialog.focus();
      } else if (!dialog.contains(active) || active === dialog) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    // Khóa cuộn trang khi dialog mở
    document.body.style.overflow = "hidden";

    // Ưu tiên nút Hủy nếu có; khi đang gửi thì giữ focus ở hộp thoại.
    const focusFrame = requestAnimationFrame(() => {
      if (isLoading) dialogRef.current?.focus();
      else (hideCancel ? confirmRef.current : cancelRef.current)?.focus();
    });

    return () => {
      cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", handleKeyDown);
      // Trả overflow về giá trị cũ thay vì "unset"
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, isLoading, hideCancel]);

  if (!isOpen) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={handleClose}
      />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl transition-all">
        <div className={cn("flex gap-4", layout === "stacked" ? "items-center" : "items-start")}>
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full",
              compactHeader ? "h-8 w-8" : "h-11 w-11",
              variant === "destructive"
                ? "bg-danger/10 text-danger"
                : "bg-brand-subtle text-brand"
            )}
          >
            {variant === "destructive" ? (
              <svg className={compactHeader ? "h-5 w-5" : "h-6 w-6"} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            ) : (
              <svg className={compactHeader ? "h-5 w-5" : "h-6 w-6"} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            )}
          </div>

          <div className={cn("flex-1", layout === "stacked" && "min-w-0")}>
            <h3
              id={titleId}
              className={cn(
                "text-base font-semibold text-foreground",
                compactHeader && "flex min-h-8 items-center"
              )}
            >
              {title}
            </h3>
            {layout === "inline" && <div className="mt-2 text-sm text-muted">{description}</div>}
          </div>
        </div>
        {layout === "stacked" && <div className="mt-4 text-sm text-muted">{description}</div>}

        <div className="mt-6 flex items-center justify-end gap-3">
          {!hideCancel && <Button
            ref={cancelRef}
            variant="secondary"
            disabled={isLoading}
            onClick={handleClose}
          >
            {cancelText}
          </Button>}
          <Button
            ref={confirmRef}
            type="button"
            variant={variant === "destructive" ? "destructive" : "primary"}
            isLoading={isLoading}
            onClick={onConfirm}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </div>
  );
}
