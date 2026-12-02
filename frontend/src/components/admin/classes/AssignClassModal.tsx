"use client";

import React, { useState, useCallback } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useAssignClass } from "@/hooks/useClasses";
import { calculateAgeInMonths, fitsAgeRange, formatDate, formatAgeFriendly, getGradeLevelTheme } from "@/lib/classAge";
import { toApiError } from "@/lib/axios";
import type { ClassResponse, ClassPlacementResponse } from "@/types/class";

interface AssignClassModalProps {
  placement: ClassPlacementResponse | null;
  classes: ClassResponse[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

interface AssignClassFormValues {
  classSelection: string; // cls.id | "__REMOVE__" | ""
}

function toClassId(selection: string): string | null {
  return selection === "__REMOVE__" || selection === "" ? null : selection;
}

export function AssignClassModal({
  placement,
  classes,
  isOpen,
  onClose,
  onSuccess,
}: AssignClassModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);

  const assignMutation = useAssignClass();

  const {
    control,
    register,
    handleSubmit,
  } = useForm<AssignClassFormValues>({
    defaultValues: {
      classSelection: placement?.classId ?? "",
    },
  });

  const selectedSelection = useWatch({ control, name: "classSelection" });

  const handleClose = useCallback(() => {
    if (assignMutation.isPending) return;
    setServerError(null);
    onClose();
  }, [assignMutation.isPending, onClose]);

  const { containerRef } = useFocusTrap({
    isOpen,
    isLoading: assignMutation.isPending,
    onClose: handleClose,
  });

  if (!isOpen || !placement) return null;

  const ageInMonths = calculateAgeInMonths(placement.dateOfBirth);
  const currentClassId = placement.classId;

  // Tìm tất cả lớp thuộc khối có khoảng tuổi nửa mở [min, max) khớp độ tuổi của trẻ
  const suggestedClasses = classes.filter((c) =>
    fitsAgeRange(ageInMonths, c.minAgeMonths, c.maxAgeMonths)
  );

  const targetClassId = toClassId(selectedSelection);
  const isNoChange = targetClassId === currentClassId;

  const onSubmit = async (values: AssignClassFormValues) => {
    setServerError(null);
    const resolvedClassId = toClassId(values.classSelection);

    if (resolvedClassId === currentClassId) {
      if (resolvedClassId === null) {
        setServerError("Trẻ chưa được xếp lớp.");
      } else {
        setServerError("Trẻ đã ở lớp này.");
      }
      return;
    }

    try {
      const updatedPlacement = await assignMutation.mutateAsync({
        childId: placement.childId,
        data: {
          classId: resolvedClassId,
        },
      });

      if (updatedPlacement.classId) {
        onSuccess(`Đã xếp bé ${updatedPlacement.fullName} vào ${updatedPlacement.className} thành công.`);
      } else {
        onSuccess(`Đã gỡ bé ${updatedPlacement.fullName} khỏi lớp học thành công.`);
      }

      handleClose();
    } catch (err) {
      const apiErr = toApiError(err);
      setServerError(apiErr.message);
    }
  };

  const isRemoving = targetClassId === null && placement.classId !== null;
  const classSelectionField = register("classSelection");

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
      aria-labelledby="assign-class-modal-title"
    >
      {/* Lớp nền mờ */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={handleClose}
      />

      {/* Khối hộp thoại xếp lớp */}
      <div className="relative z-10 w-full max-w-lg max-h-[90vh] flex flex-col rounded-3xl border border-border bg-card shadow-xl transition-all overflow-hidden">
        {/* Tiêu đề hộp thoại */}
        <div className="flex items-center justify-between p-5 border-b border-border/80 bg-[#FAFBF7]">
          <div>
            <h3 id="assign-class-modal-title" className="text-base font-bold text-foreground">
              {placement.classId ? "Chuyển lớp học cho trẻ" : "Xếp trẻ vào lớp học"}
            </h3>
            <p className="text-xs text-muted mt-0.5">Bé: {placement.fullName}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={assignMutation.isPending}
            className="p-1.5 rounded-full text-muted hover:text-foreground hover:bg-black/5 transition-all"
            aria-label="Đóng hộp thoại"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Thân biểu mẫu cuộn được */}
        <form onSubmit={handleSubmit(onSubmit)} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Thông tin trẻ (Tối thiểu theo AC-CLASS-04) */}
          <div className="p-4 rounded-2xl bg-[#F8F8F9] border border-border space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted">Họ và tên trẻ:</span>
              <span className="font-bold text-foreground text-sm">{placement.fullName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Ngày sinh:</span>
              <span className="font-semibold text-foreground">
                {formatDate(placement.dateOfBirth)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Độ tuổi hiện tại:</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-brand bg-brand-subtle px-2.5 py-0.5 rounded-full">
                <span>🎂</span>
                <span>{formatAgeFriendly(ageInMonths)}</span>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Lớp hiện tại:</span>
              <span className="font-semibold text-foreground">
                {placement.className ?? (
                  <span className="text-muted italic">Chưa xếp lớp</span>
                )}
              </span>
            </div>
          </div>

          {/* Hướng dẫn lựa chọn lớp */}
          <div>
            <label className="text-xs font-bold text-foreground block mb-1">
              Chọn lớp học theo độ tuổi: <span className="text-danger">*</span>
            </label>

            <div className="space-y-2.5">
              {classes.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[#F8F8F9] border border-border text-center text-xs text-muted">
                  Đang tải danh sách lớp học hoặc chưa có lớp khả dụng.
                </div>
              ) : (
                classes.map((cls) => {
                  const isSelected = targetClassId === cls.id;
                  const isCurrent = placement.classId === cls.id;
                  const fits = fitsAgeRange(ageInMonths, cls.minAgeMonths, cls.maxAgeMonths);
                  const isFull =
                    cls.maxCapacity !== null && !isCurrent && cls.childCount >= cls.maxCapacity;
                  const isUnderMin =
                    cls.minCapacity !== null && cls.childCount < cls.minCapacity;

                  const theme = getGradeLevelTheme({
                    gradeLevelId: cls.gradeLevel.id,
                    minAgeMonths: cls.minAgeMonths,
                    maxAgeMonths: cls.maxAgeMonths,
                    name: cls.gradeLevel.name,
                  });

                  return (
                    <label
                      key={cls.id}
                      htmlFor={`class-radio-${cls.id}`}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${isSelected
                        ? "border-brand bg-brand-subtle/40 ring-1 ring-brand"
                        : "border-border hover:border-border/80 bg-card hover:bg-[#F8F8F9]"
                        }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          id={`class-radio-${cls.id}`}
                          type="radio"
                          value={cls.id}
                          {...classSelectionField}
                          onChange={(e) => {
                            classSelectionField.onChange(e);
                            setServerError(null);
                          }}
                          className="w-4 h-4 text-brand focus:ring-brand"
                        />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                              <span>{theme.icon}</span>
                              <span>{cls.name}</span>
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                            >
                              Khối {cls.gradeLevel.name}
                            </span>
                            {isCurrent && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-200 text-gray-700">
                                Lớp hiện tại
                              </span>
                            )}
                            {fits && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E8F8F1] text-[#1A624C] border border-[#A7E5D2]/60">
                                ✓ Khớp độ tuổi
                              </span>
                            )}
                            {isFull && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-danger-bg text-danger border border-danger-border">
                                Đã đủ sĩ số
                              </span>
                            )}
                            {isUnderMin && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/80">
                                Dưới tối thiểu ({cls.childCount}/{cls.minCapacity})
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted mt-0.5">
                            Độ tuổi quy định: {cls.minAgeMonths} ≤ tuổi &lt; {cls.maxAgeMonths} tháng ·{" "}
                            {cls.maxCapacity !== null
                              ? `${cls.childCount}/${cls.maxCapacity} trẻ`
                              : `${cls.childCount} trẻ`}
                            {cls.minCapacity !== null ? ` · tối thiểu ${cls.minCapacity}` : ""}
                          </p>
                        </div>
                      </div>

                      {!fits && (
                        <span className="text-[10px] text-[#E8916E] font-medium shrink-0">
                          Khác nhóm tuổi
                        </span>
                      )}
                    </label>
                  );
                })
              )}

              {/* Tùy chọn Gỡ khỏi lớp nếu trẻ đã có lớp */}
              {placement.classId && (
                <label
                  htmlFor="class-radio-remove"
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${isRemoving
                    ? "border-danger bg-danger-bg ring-1 ring-danger"
                    : "border-dashed border-border hover:border-danger/40 bg-card hover:bg-danger-bg/20"
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      id="class-radio-remove"
                      type="radio"
                      value="__REMOVE__"
                      {...classSelectionField}
                      onChange={(e) => {
                        classSelectionField.onChange(e);
                        setServerError(null);
                      }}
                      className="w-4 h-4 text-danger focus:ring-danger"
                    />
                    <div>
                      <span className="text-xs font-bold text-danger">Gỡ trẻ khỏi lớp</span>
                      <p className="text-[11px] text-muted mt-0.5">
                        Chuyển trẻ về trạng thái &quot;Chưa xếp lớp&quot; (dành cho trẻ tạm nghỉ hoặc chờ xếp lại)
                      </p>
                    </div>
                  </div>
                </label>
              )}
            </div>
          </div>

          {/* Gợi ý nếu chọn lớp không khớp độ tuổi */}
          {targetClassId !== null &&
            !fitsAgeRange(
              ageInMonths,
              classes.find((c) => c.id === targetClassId)?.minAgeMonths ?? null,
              classes.find((c) => c.id === targetClassId)?.maxAgeMonths ?? null
            ) && (
              <div className="p-3 rounded-xl bg-[#FFF9E6] border border-[#FFF3DD] text-[11px] text-[#7A5B00] flex items-start gap-2">
                <span className="shrink-0 mt-0.5">💡</span>
                <div className="leading-relaxed">
                  Lưu ý: Bé hiện tại là {ageInMonths} tháng tuổi. Lớp này không khớp độ tuổi.
                  {suggestedClasses.length === 1
                    ? ` Độ tuổi của bé phù hợp nhất với ${suggestedClasses[0].name} (${suggestedClasses[0].minAgeMonths}–${suggestedClasses[0].maxAgeMonths} tháng).`
                    : suggestedClasses.length > 1
                      ? ` Độ tuổi của bé phù hợp nhất với Khối ${suggestedClasses[0].gradeLevel.name} (${suggestedClasses.map((c) => c.name).join(", ")}, ${suggestedClasses[0].minAgeMonths}–${suggestedClasses[0].maxAgeMonths} tháng).`
                      : " Bé hiện không nằm trong độ tuổi 36–72 tháng của trường."}
                </div>
              </div>
            )}

          {/* Gợi ý nếu chọn lớp đã đủ sĩ số tối đa */}
          {targetClassId !== null &&
            targetClassId !== placement.classId &&
            (() => {
              const selectedTargetClass = classes.find((c) => c.id === targetClassId);
              if (
                !selectedTargetClass ||
                selectedTargetClass.maxCapacity === null ||
                selectedTargetClass.childCount < selectedTargetClass.maxCapacity
              ) {
                return null;
              }
              return (
                <div className="p-3 rounded-xl bg-danger-bg border border-danger-border text-[11px] text-danger flex items-start gap-2">
                  <span className="shrink-0 mt-0.5">🚫</span>
                  <div className="leading-relaxed">
                    Lưu ý: Lớp <strong>{selectedTargetClass.name}</strong> hiện đã đạt sĩ số tối đa (
                    {selectedTargetClass.childCount}/{selectedTargetClass.maxCapacity} trẻ).
                  </div>
                </div>
              );
            })()}

          {/* Thông báo lỗi từ server */}
          {serverError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger-bg border border-danger-border text-xs text-danger flex items-start gap-2"
            >
              <span className="shrink-0 mt-0.5">⚠️</span>
              <div className="leading-relaxed">{serverError}</div>
            </div>
          )}

          {/* Các nút thao tác cuối hộp thoại */}
          <div className="pt-3 border-t border-border flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={assignMutation.isPending}
              className="px-4 py-2 rounded-full text-xs font-semibold text-muted hover:text-foreground hover:bg-black/5 transition-all"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={
                assignMutation.isPending ||
                isNoChange ||
                (placement.classId === null && targetClassId === null)
              }
              className={`px-5 py-2 rounded-full text-xs font-bold text-white shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2 ${
                isRemoving
                  ? "bg-danger hover:bg-danger-hover"
                  : "bg-brand hover:bg-brand-hover"
              }`}
            >
              {assignMutation.isPending ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Đang xử lý...</span>
                </>
              ) : isRemoving ? (
                <span>Xác nhận gỡ lớp</span>
              ) : (
                <span>Xác nhận xếp lớp</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
