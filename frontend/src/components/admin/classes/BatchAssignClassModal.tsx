"use client";

import React, { useState, useCallback, useMemo, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useBatchAssignClass } from "@/hooks/useClasses";
import {
  calculateAgeInMonths,
  fitsAgeRange,
  formatAgeFriendly,
  getGradeLevelTheme,
} from "@/lib/classAge";
import { toApiError } from "@/lib/axios";
import type { ClassPlacementResponse, ClassResponse } from "@/types/class";

interface BatchAssignClassModalProps {
  selectedChildren: ClassPlacementResponse[];
  classes: ClassResponse[];
  maxBatchSize?: number;
  isOpen: boolean;
  onRemoveChild: (childId: string) => void;
  onClearSelection: () => void;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

interface BatchAssignFormValues {
  classId: string;
}

export function BatchAssignClassModal({
  selectedChildren,
  classes,
  maxBatchSize = 50,
  isOpen,
  onRemoveChild,
  onClearSelection,
  onClose,
  onSuccess,
}: BatchAssignClassModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmTargetClass, setConfirmTargetClass] = useState<ClassResponse | null>(null);
  const classSelectRef = useRef<HTMLSelectElement | null>(null);

  const batchAssignMutation = useBatchAssignClass();

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BatchAssignFormValues>({
    defaultValues: {
      classId: "",
    },
  });

  const watchedClassId = useWatch({ control, name: "classId" }) ?? "";

  const handleClose = useCallback(() => {
    if (batchAssignMutation.isPending) return;
    setConfirmTargetClass(null);
    setServerError(null);
    onClose();
  }, [batchAssignMutation.isPending, onClose]);

  const { containerRef } = useFocusTrap({
    isOpen: isOpen && confirmTargetClass === null,
    isLoading: batchAssignMutation.isPending,
    onClose: handleClose,
    initialFocusRef: classSelectRef,
  });

  const targetClass = useMemo(
    () => classes.find((c) => c.id === watchedClassId) ?? null,
    [classes, watchedClassId]
  );

  const childrenWithAge = useMemo(
    () =>
      selectedChildren.map((child) => ({
        child,
        ageInMonths: calculateAgeInMonths(child.dateOfBirth),
      })),
    [selectedChildren]
  );

  const ageMismatchedChildren = useMemo(() => {
    if (!targetClass) return [];
    return childrenWithAge.filter(
      ({ ageInMonths }) =>
        !fitsAgeRange(ageInMonths, targetClass.minAgeMonths, targetClass.maxAgeMonths)
    );
  }, [childrenWithAge, targetClass]);

  if (!isOpen || selectedChildren.length === 0) return null;

  const targetTheme = targetClass
    ? getGradeLevelTheme({
      gradeLevelId: targetClass.gradeLevel.id,
      minAgeMonths: targetClass.minAgeMonths,
      maxAgeMonths: targetClass.maxAgeMonths,
      name: targetClass.gradeLevel.name,
    })
    : null;

  const projectedChildCount = targetClass
    ? targetClass.childCount + selectedChildren.length
    : 0;
  const exceedsMaxCapacity =
    targetClass !== null &&
    targetClass.maxCapacity !== null &&
    projectedChildCount > targetClass.maxCapacity;

  const classIdField = register("classId", {
    validate: (value) => value.trim().length > 0 || "Vui lòng chọn lớp đích để xếp trẻ.",
  });

  const onFormSubmit = (values: BatchAssignFormValues) => {
    setServerError(null);
    const chosen = classes.find((c) => c.id === values.classId);
    if (!chosen) {
      setServerError("Lớp học đã chọn không còn tồn tại. Vui lòng chọn lại.");
      return;
    }
    setConfirmTargetClass(chosen);
  };

  const handleConfirmBatchAssign = async () => {
    if (!confirmTargetClass || batchAssignMutation.isPending) return;

    setServerError(null);
    try {
      await batchAssignMutation.mutateAsync({
        classId: confirmTargetClass.id,
        childIds: selectedChildren.map((c) => c.childId),
      });

      const assignedCount = selectedChildren.length;
      const targetName = confirmTargetClass.name;
      setConfirmTargetClass(null);
      onClearSelection();
      onSuccess(`Đã xếp ${assignedCount} trẻ vào lớp ${targetName} thành công.`);
      onClose();
    } catch (err) {
      // Đóng hộp thoại xác nhận và giữ nguyên lựa chọn để Admin chỉnh lại theo lỗi 400/409
      setConfirmTargetClass(null);
      setServerError(toApiError(err).message);
    }
  };

  return (
    <>
      <div
        ref={containerRef}
        tabIndex={-1}
        className={
          confirmTargetClass !== null
            ? "hidden"
            : "fixed inset-0 z-50 flex items-center justify-center p-4"
        }
        aria-modal="true"
        role="dialog"
        aria-labelledby="batch-assign-modal-title"
      >
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
          onClick={handleClose}
        />

        <div className="relative z-10 w-full max-w-lg max-h-[90vh] flex flex-col rounded-3xl border border-border bg-card shadow-xl transition-all overflow-hidden">
          {/* Tiêu đề modal */}
          <div className="flex items-center justify-between p-5 border-b border-border/80 bg-[#FAFBF7]">
            <div className="min-w-0 pr-3">
              <h3 id="batch-assign-modal-title" className="text-base font-bold text-foreground">
                Xếp nhiều trẻ vào một lớp
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Đã chọn <strong>{selectedChildren.length}</strong> trẻ chưa xếp lớp (tối đa {maxBatchSize} trẻ/lần).
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              disabled={batchAssignMutation.isPending}
              className="p-1.5 rounded-full text-muted hover:text-foreground hover:bg-black/5 transition-all cursor-pointer disabled:opacity-50 shrink-0"
              aria-label="Đóng hộp thoại"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <form onSubmit={handleSubmit(onFormSubmit)} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Danh sách trẻ đã chọn */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-foreground">
                  Danh sách trẻ sẽ xếp ({selectedChildren.length})
                </span>
                <span className="text-[11px] text-muted">Có thể bỏ nhanh trẻ khỏi lô bằng nút ×</span>
              </div>

              <div className="max-h-36 overflow-y-auto rounded-2xl border border-border bg-[#FAFBF7] p-2.5 flex flex-wrap gap-1.5">
                {childrenWithAge.map(({ child, ageInMonths }) => {
                  const isMismatch =
                    targetClass !== null &&
                    !fitsAgeRange(ageInMonths, targetClass.minAgeMonths, targetClass.maxAgeMonths);

                  return (
                    <span
                      key={child.childId}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border max-w-full ${isMismatch
                        ? "bg-amber-50 text-amber-900 border-amber-300"
                        : "bg-card text-foreground border-border"
                        }`}
                    >
                      <span className="truncate max-w-[160px]">{child.fullName}</span>
                      <span className="text-[10px] text-muted shrink-0">
                        ({formatAgeFriendly(ageInMonths)})
                      </span>
                      <button
                        type="button"
                        disabled={batchAssignMutation.isPending}
                        onClick={() => {
                          setServerError(null);
                          onRemoveChild(child.childId);
                        }}
                        className="ml-0.5 text-muted hover:text-danger transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                        aria-label={`Bỏ chọn bé ${child.fullName}`}
                        title={`Bỏ chọn bé ${child.fullName}`}
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Chọn lớp đích */}
            <div className="space-y-1.5">
              <label
                htmlFor="batch-assign-target-class"
                className="text-xs font-bold text-foreground block"
              >
                Chọn lớp đích <span className="text-danger">*</span>
              </label>

              <select
                id="batch-assign-target-class"
                disabled={batchAssignMutation.isPending || classes.length === 0}
                aria-invalid={Boolean(errors.classId)}
                aria-describedby={errors.classId ? "batch-assign-class-error" : undefined}
                {...classIdField}
                ref={(element) => {
                  classIdField.ref(element);
                  classSelectRef.current = element;
                }}
                onChange={(e) => {
                  classIdField.onChange(e);
                  setServerError(null);
                }}
                className="w-full h-10 px-3.5 rounded-2xl border border-border bg-[#FAFBF7] text-xs font-semibold text-foreground focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:opacity-65 transition-all"
              >
                <option value="">-- Chọn lớp đang hoạt động --</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} — Khối {cls.gradeLevel.name} (
                    {cls.maxCapacity !== null
                      ? `${cls.childCount}/${cls.maxCapacity} trẻ`
                      : `${cls.childCount} trẻ`}
                    )
                  </option>
                ))}
              </select>

              {errors.classId?.message && (
                <p id="batch-assign-class-error" className="text-[11px] font-medium text-danger">
                  {errors.classId.message}
                </p>
              )}
            </div>

            {/* Tóm tắt lớp đích & cảnh báo trước (không chặn bấm xác nhận) */}
            {targetClass && targetTheme && (
              <div className="space-y-2">
                <div
                  className={`p-3 rounded-2xl border text-[11px] space-y-1 ${targetTheme.badgeBg} ${targetTheme.badgeText} ${targetTheme.badgeBorder}`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <span>{targetTheme.icon}</span>
                    <span>
                      {targetClass.name} · Khối {targetClass.gradeLevel.name} (
                      {targetClass.minAgeMonths} ≤ tuổi &lt; {targetClass.maxAgeMonths} tháng)
                    </span>
                  </div>
                  <div>
                    Sĩ số hiện tại: <strong>{targetClass.childCount}</strong>
                    {targetClass.maxCapacity !== null ? `/${targetClass.maxCapacity}` : ""} trẻ
                    {" → "}Dự kiến sau khi xếp:{" "}
                    <strong>
                      {projectedChildCount}
                      {targetClass.maxCapacity !== null ? `/${targetClass.maxCapacity}` : ""} trẻ
                    </strong>
                  </div>
                </div>

                {ageMismatchedChildren.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900 flex items-start gap-2">
                    <span className="shrink-0 mt-0.5">💡</span>
                    <div className="leading-relaxed [overflow-wrap:anywhere]">
                      Cảnh báo trước: <strong>{ageMismatchedChildren.length}</strong> trẻ không khớp
                      độ tuổi Khối {targetClass.gradeLevel.name} (
                      {ageMismatchedChildren
                        .map(({ child, ageInMonths }) => `${child.fullName} - ${ageInMonths} tháng`)
                        .join(", ")}
                      ). Theo nguyên tắc tất cả hoặc không, hệ thống sẽ từ chối cả lô nếu tiếp tục.
                    </div>
                  </div>
                )}

                {exceedsMaxCapacity && (
                  <div className="p-3 rounded-xl bg-danger-bg border border-danger-border text-[11px] text-danger flex items-start gap-2">
                    <span className="shrink-0 mt-0.5">🚫</span>
                    <div className="leading-relaxed">
                      Cảnh báo trước: Lớp {targetClass.name} chỉ còn{" "}
                      <strong>{Math.max(0, (targetClass.maxCapacity ?? 0) - targetClass.childCount)}</strong>{" "}
                      chỗ trống, không đủ cho {selectedChildren.length} trẻ đã chọn.
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Thông báo lỗi nguyên văn từ backend (400 / 404 / 409) */}
            {serverError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-danger-bg border border-danger-border text-xs text-danger flex items-start gap-2"
              >
                <span className="shrink-0 mt-0.5">⚠️</span>
                <div className="leading-relaxed [overflow-wrap:anywhere]">{serverError}</div>
              </div>
            )}

            {/* Chân modal */}
            <div className="pt-3 border-t border-border flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                disabled={batchAssignMutation.isPending}
                className="px-4 py-2 rounded-full text-xs font-semibold text-muted hover:text-foreground hover:bg-black/5 transition-all cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={batchAssignMutation.isPending || classes.length === 0}
                className="px-5 py-2 rounded-full text-xs font-bold text-white bg-brand hover:bg-brand-hover shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                Tiếp tục xếp lớp ({selectedChildren.length})
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Hộp thoại xác nhận xếp nhiều trẻ vào lớp */}
      <ConfirmDialog
        isOpen={confirmTargetClass !== null}
        title="Xác nhận xếp nhiều trẻ vào lớp"
        confirmText="Xác nhận xếp lớp"
        cancelText="Xem lại"
        variant="primary"
        isLoading={batchAssignMutation.isPending}
        onClose={() => {
          if (!batchAssignMutation.isPending) {
            setConfirmTargetClass(null);
          }
        }}
        onConfirm={handleConfirmBatchAssign}
        description={
          confirmTargetClass ? (
            <div className="space-y-2.5 text-xs text-muted">
              <p className="leading-relaxed">
                Bạn có chắc chắn muốn xếp{" "}
                <strong className="text-foreground">{selectedChildren.length} trẻ</strong> vào lớp{" "}
                <strong className="text-foreground">{confirmTargetClass.name}</strong> (Khối{" "}
                {confirmTargetClass.gradeLevel.name})?
              </p>
              <div className="max-h-32 overflow-y-auto overscroll-contain p-2.5 rounded-xl bg-[#FAFBF7] border border-border text-[11px] text-foreground leading-relaxed [overflow-wrap:anywhere]">
                Danh sách trẻ: {selectedChildren.map((c) => c.fullName).join(", ")}
              </div>
              <p className="text-[11px] text-muted leading-relaxed">
                Nguyên tắc tất cả hoặc không: nếu có trẻ lệch độ tuổi hoặc lớp không đủ chỗ theo
                sĩ số tối đa, hệ thống sẽ không xếp trẻ nào trong lô này.
              </p>
            </div>
          ) : null
        }
      />
    </>
  );
}
