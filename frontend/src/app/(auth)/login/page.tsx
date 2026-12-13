"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { useAuth } from "@/context/AuthContext";
import { ApiError, toApiError } from "@/lib/axios";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface LoginFormInputs {
  email: string;
  password: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { login, user, token, isLoading } = useAuth();

  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<string[]>([]);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormInputs>({
    defaultValues: {
      email: "",
      password: "",
    },
    mode: "onTouched",
  });

  // Tự động chuyển hướng về trang chủ "/" nếu người dùng đã có phiên hợp lệ
  useEffect(() => {
    if (!isLoading && token && user) {
      router.replace("/");
    }
  }, [isLoading, token, user, router]);

  function togglePassword() {
    setShowPassword((shown) => !shown);
  }

  // Alt+F8 là phím tắt hiện mật khẩu có sẵn của Edge: chặn bản gốc và dùng chung hàm với nút
  // để ô nhập và nhãn của nút luôn khớp nhau
  function handlePasswordKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.altKey && event.key === "F8") {
      event.preventDefault();
      togglePassword();
    }
  }

  async function onSubmit(data: LoginFormInputs) {
    // Che mật khẩu ngay khi gửi, giá trị vẫn giữ trong form để sửa và thử lại
    setShowPassword(false);
    setServerError(null);
    setServerFieldErrors([]);

    try {
      await login(data.email, data.password);
      // Đăng nhập thành công chỉ gọi router.replace("/"), trang chủ / lo chuyển tới trang đầu của vai trò
      router.replace("/");
    } catch (err) {
      // login() đã ném sẵn ApiError, chuyển đổi lần nữa sẽ mất message và status
      const apiErr = err instanceof ApiError ? err : toApiError(err);

      if (apiErr.errors && apiErr.errors.length > 0) {
        setServerFieldErrors(apiErr.errors);
      }

      setServerError(apiErr.message);
    }
  }

  // Tránh flash giao diện đăng nhập nếu đang khôi phục phiên hoặc đã đăng nhập
  if (isLoading || (token && user)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <p className="text-sm text-muted">Đang kiểm tra phiên làm việc...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Hệ thống Quản lý Nhà trẻ
          </h1>
          <p className="mt-1 text-sm text-muted">
            Đăng nhập để tiếp tục làm việc
          </p>
        </div>

        {serverError && (
          <div className="mb-5 rounded-lg border border-danger-border bg-danger-bg p-3.5 text-sm text-danger">
            <p className="font-medium">{serverError}</p>
            {serverFieldErrors.length > 0 && (
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs">
                {serverFieldErrors.map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-foreground"
            >
              Email
            </label>
            <div className="mt-1">
              <Input
                id="email"
                type="email"
                autoComplete="email"
                disabled={isSubmitting}
                error={errors.email?.message}
                aria-invalid={Boolean(errors.email)}
                placeholder="ten@truong.edu.vn"
                {...register("email", {
                  required: "Vui lòng nhập email",
                  pattern: {
                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    message: "Email không đúng định dạng",
                  },
                })}
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs text-danger">
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-foreground"
            >
              Mật khẩu
            </label>
            <div className="mt-1">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                disabled={isSubmitting}
                error={errors.password?.message}
                aria-invalid={Boolean(errors.password)}
                // Ẩn nút hiện mật khẩu có sẵn của Edge để ô chỉ còn một nút con mắt
                className="[&::-ms-reveal]:hidden"
                onKeyDown={handlePasswordKeyDown}
                placeholder="••••••••"
                {...register("password", {
                  required: "Vui lòng nhập mật khẩu",
                })}
                rightIcon={
                  <Button
                    variant="ghost"
                    size="sm"
                    className="-mr-2 size-9 p-0!"
                    onClick={togglePassword}
                    disabled={isSubmitting}
                    aria-controls="password"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </Button>
                }
              />
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-danger">
                {errors.password.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center rounded-lg bg-brand hover:bg-brand-hover active:bg-brand-active py-2.5 text-sm font-semibold text-white shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Đang đăng nhập...
              </>
            ) : (
              "Đăng nhập"
            )}
          </button>
        </form>
      </div>
    </main>
  );
}

// Mắt mở: đang ẩn, bấm để hiện. Mắt gạch chéo: đang hiện, bấm để ẩn.
function EyeIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.6 5.1A9.9 9.9 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.5" />
      <path d="M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="M3 3l18 18" />
    </svg>
  );
}
