"use client";

import React from "react";
import { getGradeLevelTheme } from "@/lib/classAge";
import type { ClassResponse } from "@/types/class";

interface ClassCardProps {
  classInfo: ClassResponse;
  studentCount?: number;
  isSelected: boolean;
  invalidTeacherMap?: Map<string, string>;
  onSelect: () => void;
  onEditClass: () => void;
  onArchiveClass: () => void;
  onAssignTeacher: () => void;
  onRemoveTeacher: () => void;
  onAssignAssistantTeachers: () => void;
}

export function ClassCard({
  classInfo,
  studentCount,
  isSelected,
  invalidTeacherMap,
  onSelect,
  onEditClass,
  onArchiveClass,
  onAssignTeacher,
  onRemoveTeacher,
  onAssignAssistantTeachers,
}: ClassCardProps) {
  // Xác định giao diện màu sắc và thông số theo từng khối lớp (D39 mục 3, AC-CLASS-01)
  const minMonths = classInfo.minAgeMonths;
  const maxMonths = classInfo.maxAgeMonths;
  const displayChildCount = studentCount ?? classInfo.childCount;

  // Tính nhãn năm tuổi và công thức từ khoảng tuổi của khối
  const minYears = Math.floor(minMonths / 12);
  const maxYears = Math.floor(maxMonths / 12);
  const ageLabel = `Khối ${classInfo.gradeLevel.name} · ${minYears}–${maxYears} tuổi`;
  const ageRangeFormula = `${minMonths} ≤ tuổi < ${maxMonths} tháng`;

  const theme = getGradeLevelTheme({
    gradeLevelId: classInfo.gradeLevel.id,
    minAgeMonths: minMonths,
    maxAgeMonths: maxMonths,
    name: classInfo.gradeLevel.name,
  });

  const hasTeacher = Boolean(classInfo.homeroomTeacher);
  const assistantTeachers = classInfo.assistantTeachers ?? [];
  const hasCapacityLimit =
    classInfo.minCapacity !== null || classInfo.maxCapacity !== null;
  const isUnderMinCapacity =
    classInfo.minCapacity !== null && displayChildCount < classInfo.minCapacity;
  const isAtMaxCapacity =
    classInfo.maxCapacity !== null && displayChildCount >= classInfo.maxCapacity;

  return (
    <div
      className={`relative p-5 rounded-3xl bg-[#FEFEFE] border transition-all duration-200 flex flex-col justify-between shadow-[0_2px_8px_rgba(30,60,50,0.03)] hover:shadow-[0_8px_24px_rgba(30,60,50,0.06)] hover:-translate-y-0.5 ${isSelected
        ? "border-brand ring-2 ring-brand/20 shadow-sm"
        : `border-[#ECEDEC] ${theme.borderHover}`
        }`}
    >
      <div className="space-y-4">
        {/* Phần đầu thẻ: Khối lớp, độ tuổi & Sĩ số */}
        <div className="flex items-start justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
          >
            <span>{theme.icon}</span>
            <span>{ageLabel}</span>
          </span>

          <div className="text-right shrink-0">
            <span
              className={`text-sm font-bold ${
                isAtMaxCapacity
                  ? "text-danger"
                  : isUnderMinCapacity
                    ? "text-amber-800"
                    : "text-foreground"
              }`}
            >
              {displayChildCount}
            </span>
            {classInfo.maxCapacity !== null && (
              <span className="text-xs text-muted font-medium">
                /{classInfo.maxCapacity}
              </span>
            )}
            <span className="text-xs text-muted"> trẻ</span>
          </div>
        </div>

        {/* Tên Lớp, thao tác Sửa / Lưu trữ & Quy tắc độ tuổi gọn gàng kèm Tooltip */}
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h3 className="text-lg font-bold text-foreground truncate">{classInfo.name}</h3>
              {/* Cảnh báo chưa đủ cấu hình nếu chưa có GVCN */}
              {!hasTeacher && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full shrink-0">
                  <span>Chưa có GVCN</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onEditClass}
                className="px-2.5 py-1 min-h-[32px] rounded-full text-xs font-semibold text-brand hover:bg-brand-subtle border border-transparent hover:border-brand-subtle transition-all cursor-pointer flex items-center gap-1"
                title={`Chỉnh sửa lớp ${classInfo.name}`}
                aria-label={`Sửa lớp ${classInfo.name}`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                  />
                </svg>
                <span>Sửa</span>
              </button>

              <button
                type="button"
                onClick={onArchiveClass}
                className="p-1.5 min-h-[32px] min-w-[32px] rounded-full text-muted hover:text-amber-800 hover:bg-amber-50 transition-all cursor-pointer flex items-center justify-center"
                title="Lưu trữ lớp học"
                aria-label={`Lưu trữ lớp ${classInfo.name}`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"
                  />
                </svg>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            <span className="text-xs text-muted font-medium">
              {ageRangeFormula}
            </span>
            {/* Tooltip giải thích quy tắc nửa mở [min, max) */}
            <div className="relative group inline-block">
              <button
                type="button"
                tabIndex={0}
                aria-label={`Giải thích quy tắc độ tuổi ${classInfo.name}`}
                className="text-muted hover:text-foreground text-[11px] font-bold cursor-help w-4 h-4 rounded-full inline-flex items-center justify-center bg-[#F3F4F3] hover:bg-[#E5E7EB] transition-colors"
              >
                ⓘ
              </button>
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex group-focus-within:flex flex-col w-60 p-2.5 rounded-xl bg-foreground text-background text-[11px] leading-relaxed shadow-lg z-30 pointer-events-none animate-in fade-in duration-150">
                <span className="font-bold mb-0.5 text-[#C6E495]">Quy tắc nửa mở:</span>
                <span>{theme.tooltipText}</span>
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-foreground" />
              </div>
            </div>
            {hasCapacityLimit && (
              <span className="text-[11px] text-muted font-medium">
                · Sĩ số:{" "}
                {classInfo.minCapacity !== null && classInfo.maxCapacity !== null
                  ? `${classInfo.minCapacity}–${classInfo.maxCapacity} trẻ`
                  : classInfo.minCapacity !== null
                    ? `tối thiểu ${classInfo.minCapacity} trẻ`
                    : `tối đa ${classInfo.maxCapacity} trẻ`}
              </span>
            )}
          </div>

          {(isUnderMinCapacity || isAtMaxCapacity) && (
            <div className="mt-2 space-y-1.5">
              {isUnderMinCapacity && (
                <div
                  role="status"
                  className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px] font-medium text-amber-900 flex items-center gap-1.5"
                >
                  <span aria-hidden="true">⚠️</span>
                  <span>
                    Dưới sĩ số tối thiểu (hiện có {displayChildCount}/{classInfo.minCapacity} trẻ)
                  </span>
                </div>
              )}

              {isAtMaxCapacity && (
                <div
                  role="status"
                  className="px-2.5 py-1.5 rounded-xl bg-danger-bg border border-danger-border text-[11px] font-medium text-danger flex items-center gap-1.5"
                >
                  <span aria-hidden="true">🚫</span>
                  <span>
                    Đã đủ sĩ số tối đa ({displayChildCount}/{classInfo.maxCapacity} trẻ)
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Khối Giáo viên Chủ nhiệm (GVCN) */}
        <div className="pt-2 border-t border-[#F3F4F3]">
          <div
            className={`flex items-center justify-between p-2.5 rounded-2xl border transition-colors ${hasTeacher
              ? "bg-[#FAFBF7] border-[#ECEDEC]"
              : "bg-amber-50/40 border-amber-200/60"
              }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${hasTeacher
                  ? "bg-brand-subtle text-brand border border-brand/20"
                  : "bg-amber-100 text-amber-800 border border-amber-200"
                  }`}
              >
                {hasTeacher
                  ? classInfo.homeroomTeacher!.fullName.charAt(0).toUpperCase()
                  : "👩‍🏫"}
              </div>
              <div className="min-w-0">
                <span className="text-[10px] text-muted uppercase font-bold tracking-wider block">
                  Giáo viên chủ nhiệm
                </span>
                <span className="text-xs font-bold text-foreground truncate block mt-0.5">
                  {hasTeacher ? (
                    classInfo.homeroomTeacher!.fullName
                  ) : (
                    <span className="text-amber-800 font-semibold">Chưa phân công</span>
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-2">
              {hasTeacher ? (
                <>
                  <button
                    type="button"
                    onClick={onAssignTeacher}
                    className="px-3 py-1.5 min-h-[36px] rounded-full text-xs font-semibold text-brand hover:bg-brand-subtle border border-transparent hover:border-brand-subtle transition-all cursor-pointer flex items-center justify-center"
                    title="Đổi giáo viên chủ nhiệm"
                  >
                    Đổi
                  </button>
                  <button
                    type="button"
                    onClick={onRemoveTeacher}
                    className="p-2 min-h-[36px] min-w-[36px] rounded-full text-muted hover:text-danger hover:bg-danger-bg transition-all cursor-pointer flex items-center justify-center"
                    title="Gỡ giáo viên chủ nhiệm"
                    aria-label={`Gỡ giáo viên chủ nhiệm của ${classInfo.name}`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.75}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                      />
                    </svg>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onAssignTeacher}
                  className="px-3.5 py-2 min-h-[36px] rounded-full text-xs font-bold bg-[#E8916E] hover:bg-[#D96B43] text-white shadow-xs transition-all cursor-pointer flex items-center gap-1"
                >
                  <span>Phân công</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Khối Giáo viên Phụ (Bảo mẫu / GV Phụ tá) (FR-CLASS-02) */}
        <div className="pt-2 border-t border-[#F3F4F3]">
          <div className="p-2.5 rounded-2xl border bg-[#FAFBF7] border-[#ECEDEC] transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 bg-[#EAF7FC] text-[#17627D] border border-[#D5E3F2]">
                  🥣
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] text-muted uppercase font-bold tracking-wider block">
                      Giáo viên phụ
                    </span>
                    {assistantTeachers.length > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EAF7FC] text-[#17627D] border border-[#D5E3F2]">
                        {assistantTeachers.length}
                      </span>
                    )}
                  </div>
                  {assistantTeachers.length === 0 && (
                    <span className="text-xs text-muted italic block mt-0.5">
                      Chưa phân công
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onAssignAssistantTeachers}
                className={
                  assistantTeachers.length > 0
                    ? "px-3.5 py-2 min-h-[36px] rounded-full text-xs font-semibold text-brand hover:bg-brand-subtle border border-transparent hover:border-brand-subtle transition-all cursor-pointer shrink-0 ml-2 flex items-center justify-center"
                    : "px-3.5 py-2 min-h-[36px] rounded-full text-xs font-bold bg-[#EAF7FC] hover:bg-[#D5E3F2] text-[#17627D] border border-[#D5E3F2] shadow-2xs transition-all cursor-pointer flex items-center gap-1 shrink-0 ml-2"
                }
                title={
                  assistantTeachers.length > 0
                    ? "Chỉnh sửa danh sách giáo viên phụ"
                    : "Phân công giáo viên phụ"
                }
              >
                <span>{assistantTeachers.length > 0 ? "Sửa" : "Phân công"}</span>
              </button>
            </div>

            {/* Danh sách badge giáo viên phụ (Đánh dấu người bị vô hiệu hóa hoặc không còn là giáo viên) */}
            {assistantTeachers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-[#ECEDEC]/60">
                {assistantTeachers.map((teacher) => {
                  const invalidReason = invalidTeacherMap?.get(teacher.userId);
                  const isInvalid = Boolean(invalidReason);

                  return (
                    <span
                      key={teacher.userId}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-2xs max-w-full ${
                        isInvalid
                          ? "bg-danger-bg text-danger border-danger-border"
                          : "bg-[#EAF7FC] text-[#17627D] border-[#D5E3F2]"
                      }`}
                      title={isInvalid ? `Tài khoản giáo viên phụ này: ${invalidReason}` : undefined}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isInvalid ? "bg-danger" : "bg-[#71C8E4]"
                        }`}
                      />
                      <span className="truncate max-w-[120px]">{teacher.fullName}</span>
                      {isInvalid && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/80 border border-danger-border shrink-0 text-danger whitespace-nowrap">
                          {invalidReason}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Nút lọc xem danh sách */}
      <div className="pt-4 mt-3 border-t border-[#F3F4F3]/80">
        <button
          type="button"
          onClick={onSelect}
          className={`w-full py-2 px-3 rounded-full text-xs font-semibold border transition-all text-center flex items-center justify-center gap-1.5 ${isSelected
            ? "bg-brand text-white border-brand shadow-xs"
            : "bg-[#F8F8F9] text-[#606363] border-[#ECEDEC] hover:bg-brand-subtle hover:text-brand hover:border-brand-subtle"
            }`}
        >
          <span>Xem danh sách trẻ ({displayChildCount})</span>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
