import { Suspense } from "react";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { AllergyWarningsScreen } from "./AllergyWarningsScreen";

export default function MedicalAllergyWarningsPage() {
  return <Suspense fallback={<StatusMessage status="loading" title="Đang tải cảnh báo dị ứng tuần..." />}>
    <AllergyWarningsScreen />
  </Suspense>;
}
