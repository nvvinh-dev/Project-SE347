"use client";

import React, { useState, useMemo } from "react";
import { Pagination } from "@/components/ui/Pagination";
import {
  calculateAgeInMonths,
  formatDate,
  formatAgeFriendly,
  getGradeLevelTheme,
} from "@/lib/classAge";
import { toApiError } from "@/lib/axios";
import type { ClassResponse, ClassPlacementResponse } from "@/types/class";

interface ClassPlacementTableProps {
  placements: ClassPlacementResponse[];
  classes?: ClassResponse[];
  selectedClassFilter: string;
  onFilterChange: (filter: string) => void;
  currentPage: number;
  onPageChange: (page: number) => void;
  onOpenAssignModal: (placement: ClassPlacementResponse) => void;
  selectedChildIds: string[];
  onToggleChildSelection: (childId: string) => void;
  onSetPageSelection: (childIds: string[], checked: boolean) => void;
  onSelectChildIds: (childIds: string[]) => void;
  onClearSelection: () => void;
  onOpenBatchAssignModal: () => void;
  maxBatchSize?: number;
  isLoading?: boolean;
  isError?: boolean;
  error?: unknown;
  onRetry?: () => void;
}

const ITEMS_PER_PAGE = 10;

export function ClassPlacementTable({
  placements,
  classes = [],
  selectedClassFilter,
  onFilterChange,
  currentPage,
  onPageChange,
  onOpenAssignModal,
  selectedChildIds,
  onToggleChildSelection,
  onSetPageSelection,
  onSelectChildIds,
  onClearSelection,
  onOpenBatchAssignModal,
  maxBatchSize = 50,
  isLoading = false,
  isError = false,
  error,
  onRetry,
}: ClassPlacementTableProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);

  // Đếm số lượng trẻ theo từng phân loại lớp (hỗ trợ classId và fallback tên lớp)
  const counts = useMemo(() => {
    let unassigned = 0;
    const classCounts: Record<string, number> = {};
    for (const cls of classes) {
      classCounts[cls.id] = 0;
    }

    let mam = 0;
    let choi = 0;
    let la = 0;

    for (const p of placements) {
      if (!p.classId) {
        unassigned++;
      } else {
        if (p.classId in classCounts) {
          classCounts[p.classId]++;
        }
        if (p.className?.includes("Mầm")) mam++;
        else if (p.className?.includes("Chồi")) choi++;
        else if (p.className?.includes("Lá")) la++;
      }
    }

    return {
      all: placements.length,
      unassigned,
      mam,
      choi,
      la,
      byClassId: classCounts,
    };
  }, [placements, classes]);

  // Bộ lọc theo tab và từ khóa tìm kiếm
  const filteredPlacements = useMemo(() => {
    return placements.filter((p) => {
      // Lọc theo lớp
      let matchClass = true;
      if (selectedClassFilter === "UNASSIGNED") {
        matchClass = p.classId === null;
      } else if (selectedClassFilter !== "ALL") {
        matchClass =
          p.classId === selectedClassFilter ||
          (p.className !== null && p.className === selectedClassFilter) ||
          (selectedClassFilter === "Lớp Mầm" && Boolean(p.className?.includes("Mầm"))) ||
          (selectedClassFilter === "Lớp Chồi" && Boolean(p.className?.includes("Chồi"))) ||
          (selectedClassFilter === "Lớp Lá" && Boolean(p.className?.includes("Lá")));
      }

      // Lọc theo từ khóa tìm kiếm
      const matchSearch =
        searchTerm.trim() === "" ||
        p.fullName.toLowerCase().includes(searchTerm.trim().toLowerCase());

      return matchClass && matchSearch;
    });
  }, [placements, selectedClassFilter, searchTerm]);

  // Tính tổng số trang và clamp an toàn về trang hợp lệ khi danh sách sau lọc co lại
  const totalPages = Math.max(1, Math.ceil(filteredPlacements.length / ITEMS_PER_PAGE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  // Phân trang với safePage đã clamp
  const paginatedPlacements = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredPlacements.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredPlacements, safePage]);

  const selectedChildIdSet = useMemo(() => new Set(selectedChildIds), [selectedChildIds]);

  const filteredUnassignedIds = useMemo(
    () => filteredPlacements.filter((p) => p.classId === null).map((p) => p.childId),
    [filteredPlacements]
  );

  const selectableOnPageIds = useMemo(
    () => paginatedPlacements.filter((p) => p.classId === null).map((p) => p.childId),
    [paginatedPlacements]
  );

  const selectedOnPageCount = useMemo(
    () => selectableOnPageIds.filter((id) => selectedChildIdSet.has(id)).length,
    [selectableOnPageIds, selectedChildIdSet]
  );

  const isAllPageSelected =
    selectableOnPageIds.length > 0 && selectedOnPageCount === selectableOnPageIds.length;
  const isSomePageSelected =
    selectedOnPageCount > 0 && selectedOnPageCount < selectableOnPageIds.length;

  const handleHeaderCheckboxToggle = () => {
    if (selectableOnPageIds.length === 0) return;

    if (isAllPageSelected) {
      setSelectionNotice(null);
      onSetPageSelection(selectableOnPageIds, false);
      return;
    }

    const toAdd = selectableOnPageIds.filter((id) => !selectedChildIdSet.has(id));
    if (selectedChildIds.length + toAdd.length > maxBatchSize) {
      const remainingSlots = Math.max(0, maxBatchSize - selectedChildIds.length);
      if (remainingSlots > 0) {
        onSetPageSelection(toAdd.slice(0, remainingSlots), true);
      }
      setSelectionNotice(`Mỗi lần xếp lớp tối đa ${maxBatchSize} trẻ.`);
      return;
    }

    setSelectionNotice(null);
    onSetPageSelection(selectableOnPageIds, true);
  };

  const handleRowCheckboxToggle = (childId: string) => {
    if (selectedChildIdSet.has(childId)) {
      setSelectionNotice(null);
      onToggleChildSelection(childId);
      return;
    }

    if (selectedChildIds.length >= maxBatchSize) {
      setSelectionNotice(`Mỗi lần xếp lớp tối đa ${maxBatchSize} trẻ.`);
      return;
    }

    setSelectionNotice(null);
    onToggleChildSelection(childId);
  };

  const handleSelectAllFilteredUnassigned = () => {
    if (filteredUnassignedIds.length === 0) return;
    if (filteredUnassignedIds.length > maxBatchSize) {
      onSelectChildIds(filteredUnassignedIds.slice(0, maxBatchSize));
      setSelectionNotice(`Đã chọn ${maxBatchSize} trẻ đầu tiên theo giới hạn mỗi lần xếp.`);
      return;
    }
    setSelectionNotice(null);
    onSelectChildIds(filteredUnassignedIds);
  };

  // Danh sách các tab bộ lọc
  const filterTabs = useMemo(() => {
    if (classes.length > 0) {
      return [
        { label: "Tất cả", count: isError ? "—" : counts.all, value: "ALL", dotColor: null },
        { label: "Chờ xếp lớp", count: isError ? "—" : counts.unassigned, value: "UNASSIGNED", dotColor: "bg-amber-500" },
        ...classes.map((cls) => {
          const theme = getGradeLevelTheme({
            gradeLevelId: cls.gradeLevel.id,
            minAgeMonths: cls.minAgeMonths,
            maxAgeMonths: cls.maxAgeMonths,
            name: cls.gradeLevel.name,
          });
          return {
            label: cls.name,
            count: isError ? "—" : (counts.byClassId[cls.id] ?? 0),
            value: cls.id,
            dotColor: theme.dotColor,
          };
        }),
      ];
    }

    return [
      { label: "Tất cả", count: isError ? "—" : counts.all, value: "ALL", dotColor: null },
      { label: "Chờ xếp lớp", count: isError ? "—" : counts.unassigned, value: "UNASSIGNED", dotColor: "bg-amber-500" },
      { label: "Lớp Mầm", count: isError ? "—" : counts.mam, value: "Lớp Mầm", dotColor: "bg-[#55B38F]" },
      { label: "Lớp Chồi", count: isError ? "—" : counts.choi, value: "Lớp Chồi", dotColor: "bg-[#71C8E4]" },
      { label: "Lớp Lá", count: isError ? "—" : counts.la, value: "Lớp Lá", dotColor: "bg-[#E8916E]" },
    ];
  }, [classes, counts, isError]);

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-[#FEFEFE] border border-[#ECEDEC] shadow-[0_2px_8px_rgba(30,60,50,0.03)] space-y-5 overflow-hidden">
      {/* Tiêu đề danh sách và các bộ lọc */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 border-b border-[#F3F4F3] pb-4 min-w-0 max-w-full">
        <div className="shrink-0 whitespace-nowrap">
          <h3
            id="class-placement-table-heading"
            tabIndex={-1}
            className="inline-block rounded-lg text-base font-bold text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Danh sách trẻ
          </h3>
        </div>

        {/* Ô tìm kiếm và các tab bộ lọc */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 min-w-0 max-w-full">
          {/* Ô tìm kiếm */}
          <div className="relative w-full sm:w-56 shrink-0">
            <input
              type="text"
              placeholder="Tìm theo tên bé..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                onPageChange(1);
              }}
              className="w-full h-9 pl-9 pr-3 rounded-full bg-[#F8F8F9] border border-[#ECEDEC] text-xs text-foreground placeholder:text-muted focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all"
            />
            <svg
              className="w-4 h-4 text-muted absolute left-3 top-2.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>

          {/* Tabs bộ lọc */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
            {filterTabs.map((tab) => {
              const isActive = selectedClassFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => {
                    onFilterChange(tab.value);
                    onPageChange(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${isActive
                    ? "bg-brand text-white shadow-xs"
                    : "bg-[#F8F8F9] text-[#606363] hover:bg-[#ECEDEC] hover:text-foreground"
                    }`}
                >
                  {tab.dotColor && (
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${isActive ? "bg-white" : tab.dotColor
                        }`}
                    />
                  )}
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${isActive
                        ? "bg-white/20 text-white"
                        : "bg-[#ECECEC] text-[#606363]"
                      }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Thanh thao tác xếp lớp hàng loạt (AC-CLASS-13, D39 mục 21) */}
      {(selectedChildIds.length > 0 || selectionNotice) && (
        <div className="p-3.5 sm:px-4 rounded-2xl bg-brand-subtle/50 border border-brand/25 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-brand text-white text-xs font-bold">
                Đã chọn {selectedChildIds.length}/{maxBatchSize} trẻ
              </span>
              <span className="text-xs font-medium text-foreground">
                Sẵn sàng xếp cùng lúc vào một lớp đang hoạt động
              </span>
            </div>
            {selectionNotice && selectedChildIds.length >= maxBatchSize && (
              <p role="alert" className="text-[11px] font-semibold text-amber-800">
                ⚠️ {selectionNotice}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {filteredUnassignedIds.length > selectableOnPageIds.length &&
              filteredUnassignedIds.length <= maxBatchSize &&
              selectedChildIds.length < filteredUnassignedIds.length && (
                <button
                  type="button"
                  onClick={handleSelectAllFilteredUnassigned}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-card hover:bg-brand-subtle text-brand border border-border transition-all cursor-pointer"
                >
                  Chọn cả {filteredUnassignedIds.length} trẻ chờ xếp
                </button>
              )}

            <button
              type="button"
              onClick={() => {
                setSelectionNotice(null);
                onClearSelection();
              }}
              className="px-3 py-1.5 rounded-full text-xs font-semibold bg-card hover:bg-black/5 text-muted hover:text-foreground border border-border transition-all cursor-pointer"
            >
              Bỏ chọn
            </button>

            <button
              type="button"
              onClick={onOpenBatchAssignModal}
              disabled={selectedChildIds.length === 0 || classes.length === 0}
              className="px-4 py-1.5 rounded-full text-xs font-bold bg-brand hover:bg-brand-hover text-white shadow-xs disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              Xếp vào lớp ({selectedChildIds.length})
            </button>
          </div>
        </div>
      )}

      {/* Bảng Dữ liệu Trẻ */}
      <div className="overflow-x-auto rounded-2xl border border-[#ECEDEC]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAFBF7] border-b border-[#ECEDEC] text-muted uppercase font-bold tracking-wider">
            <tr>
              <th className="py-3 px-3 sm:px-4 w-10 text-center">
                <input
                  type="checkbox"
                  ref={(el) => {
                    if (el) {
                      el.indeterminate = isSomePageSelected;
                    }
                  }}
                  checked={isAllPageSelected}
                  disabled={selectableOnPageIds.length === 0 || isLoading}
                  onChange={handleHeaderCheckboxToggle}
                  aria-label="Chọn tất cả trẻ chưa xếp lớp trên trang hiện tại"
                  title="Chọn tất cả trẻ chưa xếp lớp trên trang này"
                  className="w-4 h-4 rounded border-border text-brand focus:ring-brand disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed align-middle"
                />
              </th>
              <th className="py-3 px-4 whitespace-nowrap">Họ và tên trẻ</th>
              <th className="py-3 px-4 whitespace-nowrap">Ngày sinh & Độ tuổi</th>
              <th className="py-3 px-4 text-center whitespace-nowrap">Lớp hiện tại</th>
              <th className="py-3 px-4 text-center whitespace-nowrap">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F3]">
            {isLoading ? (
              // Khung xương hiển thị khi đang tải
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-4 px-3 sm:px-4 text-center">
                    <div className="w-4 h-4 rounded bg-black/5 mx-auto" />
                  </td>
                  <td className="py-4 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-black/5 shrink-0" />
                      <div className="h-4 w-32 bg-black/5 rounded" />
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    <div className="h-4 w-28 bg-black/5 rounded" />
                  </td>
                  <td className="py-4 px-4 text-center">
                    <div className="h-5 w-20 bg-black/5 rounded-full mx-auto" />
                  </td>
                  <td className="py-4 px-4 text-center">
                    <div className="h-7 w-20 bg-black/5 rounded-full mx-auto" />
                  </td>
                </tr>
              ))
            ) : isError ? (
              // Trạng thái lỗi tải dữ liệu (AC-NFR-04)
              <tr>
                <td colSpan={5} className="py-12 text-center">
                  <div className="p-4 rounded-2xl bg-danger-bg border border-danger-border text-danger text-xs font-medium inline-block max-w-lg">
                    <p className="font-bold">Không thể tải danh sách trẻ</p>
                    <p className="mt-1">{toApiError(error).message}</p>
                  </div>
                  {onRetry && (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={onRetry}
                        className="px-4 py-1.5 rounded-full text-xs font-semibold bg-danger text-white hover:bg-danger-hover transition-all cursor-pointer"
                      >
                        Thử tải lại
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ) : paginatedPlacements.length > 0 ? (
              paginatedPlacements.map((child) => {
                const ageInMonths = calculateAgeInMonths(child.dateOfBirth);
                const matchedClass = classes.find((c) => c.id === child.classId);
                const theme = matchedClass
                  ? getGradeLevelTheme({
                      gradeLevelId: matchedClass.gradeLevel.id,
                      minAgeMonths: matchedClass.minAgeMonths,
                      maxAgeMonths: matchedClass.maxAgeMonths,
                      name: matchedClass.gradeLevel.name,
                    })
                  : child.className
                    ? getGradeLevelTheme({ name: child.className })
                    : null;

                const classBadgeStyle = theme
                  ? `${theme.badgeBg} ${theme.badgeText} border ${theme.badgeBorder}`
                  : "bg-amber-50 text-amber-800 border border-amber-200/80";

                const isUnassigned = child.classId === null;
                const isChecked = isUnassigned && selectedChildIdSet.has(child.childId);

                return (
                  <tr
                    key={child.childId}
                    className={`transition-colors ${
                      isChecked ? "bg-brand-subtle/25 hover:bg-brand-subtle/35" : "hover:bg-[#F8F8F9]/80"
                    }`}
                  >
                    {/* Cột 0: Checkbox chọn trẻ chưa xếp lớp (AC-CLASS-13) */}
                    <td className="py-3.5 px-3 sm:px-4 text-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={!isUnassigned}
                        onChange={() => handleRowCheckboxToggle(child.childId)}
                        aria-label={
                          isUnassigned
                            ? `Chọn bé ${child.fullName} để xếp lớp`
                            : `Bé ${child.fullName} đã được xếp lớp`
                        }
                        title={
                          isUnassigned
                            ? `Chọn bé ${child.fullName}`
                            : "Chỉ chọn trẻ chưa xếp lớp để xếp hàng loạt"
                        }
                        className="w-4 h-4 rounded border-border text-brand focus:ring-brand disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed align-middle"
                      />
                    </td>

                    {/* Cột 1: Họ và tên trẻ (kèm Avatar ký tự đầu) */}
                    <td className="py-3.5 px-4 font-bold text-foreground text-sm">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-brand-subtle text-brand flex items-center justify-center font-bold text-xs shrink-0">
                          {child.fullName.charAt(0).toUpperCase()}
                        </div>
                        <span className="truncate">{child.fullName}</span>
                      </div>
                    </td>

                    {/* Cột 2: Ngày sinh & Độ tuổi */}
                    <td className="py-3.5 px-4 text-[#606363]">
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">{formatDate(child.dateOfBirth)}</span>
                        <span className="text-[11px] text-muted">{formatAgeFriendly(ageInMonths)}</span>
                      </div>
                    </td>

                    {/* Cột 3: Lớp hiện tại */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${classBadgeStyle}`}>
                        {child.className && theme ? (
                          <>
                            <span>{theme.icon}</span>
                            <span>{child.className}</span>
                          </>
                        ) : (
                          <>
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            <span>Chưa xếp lớp</span>
                          </>
                        )}
                      </span>
                    </td>

                    {/* Cột 4: Thao tác */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenAssignModal(child)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all whitespace-nowrap cursor-pointer ${child.classId
                          ? "bg-[#F8F8F9] hover:bg-brand-subtle text-brand border-[#ECEDEC] hover:border-brand-subtle"
                          : "bg-brand text-white border-brand hover:bg-brand-hover shadow-xs"
                          }`}
                      >
                        {child.classId ? "Chuyển lớp" : "Xếp lớp"}
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              // Trạng thái danh sách rỗng (AC-NFR-04)
              <tr>
                <td colSpan={5} className="py-12 text-center text-muted">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="text-2xl">🌱</span>
                    <span className="text-xs font-medium">
                      {searchTerm.trim()
                        ? `Không tìm thấy trẻ nào khớp với từ khóa "${searchTerm}".`
                        : "Không có trẻ nào trong danh sách này."}
                    </span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Phân trang */}
      {!isLoading && !isError && filteredPlacements.length > ITEMS_PER_PAGE && (
        <div className="pt-2">
          <Pagination
            page={safePage}
            pageSize={ITEMS_PER_PAGE}
            totalCount={filteredPlacements.length}
            onPageChange={onPageChange}
          />
        </div>
      )}
    </div>
  );
}
