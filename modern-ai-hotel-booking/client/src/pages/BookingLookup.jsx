import { getImageUrl } from "../utils/imageUrl";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { lookupBooking } from "../api/bookingApi";
import Footer from "../components/Footer";
import Navbar from "../components/Navbar";
import {
  BOOKING_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatDate,
  formatMoney,
} from "../utils/booking";

import {
  ArrowRight,
  ArrowLeft,
  Search,
  Ticket,
  Mail,
  ShieldCheck,
  CalendarDays,
  BedDouble,
  Users,
  CreditCard,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  Loader2,
  Hotel,
} from "lucide-react";

const inputClass =
  "w-full min-w-0 rounded-xl border border-[#dce6e5] bg-white py-3.5 pl-11 pr-3 text-sm text-[#102d35] outline-none transition focus:border-[#087e83] focus:ring-4 focus:ring-[#087e83]/10 placeholder:text-slate-400";

function Row({ label, value, icon: Icon }) {
  return (
    <div className="flex items-start gap-3 py-3.5 text-sm">
      <span className="mt-0.5 text-[#087e83]">
        <Icon size={18} aria-hidden="true" />
      </span>
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="ml-auto min-w-0 break-words text-right font-semibold text-[#102d35]">
        {value}
      </dd>
    </div>
  );
}

/**
 * Tra cứu đơn đặt phòng bằng mã và email (Guest hoặc Customer).
 * Mở từ link trong email xác nhận (?code=...&email=...) thì tự tra cứu ngay.
 */
function BookingLookup() {
  const location = useLocation();
  return <BookingLookupContent key={location.key} />;
}

function BookingLookupContent() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated } = useAuth();
  const initialCode =
    location.state?.bookingCode || searchParams.get("code") || "";
  const initialEmail = location.state?.email || searchParams.get("email") || "";

  const [form, setForm] = useState({ code: initialCode, email: initialEmail });
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(initialCode && initialEmail));

  const runLookup = useCallback(async (code, email) => {
    try {
      const { data } = await lookupBooking({
        code: code.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
      });

      setBooking(data);
      setError("");
    } catch (err) {
      setBooking(null);
      setError(
        err.response?.data?.message ||
          "Không thể tra cứu lúc này. Vui lòng thử lại.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode && initialEmail) runLookup(initialCode, initialEmail);
  }, [initialCode, initialEmail, runLookup]);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    setLoading(true);
    runLookup(form.code, form.email);
  };

  const customer = isAuthenticated && user?.role === "CUSTOMER";
  const pending = ["PENDING", "PENDING_PAYMENT"].includes(booking?.status);
  const cancelled = ["CANCELLED", "NO_SHOW"].includes(booking?.status);
  const StatusIcon = cancelled ? XCircle : pending ? Clock : CheckCircle2;

  return (
    <div className="min-h-screen bg-[#f5f7f7] text-[#102d35]">
      <Navbar />
      <main className="motion-safe:animate-[sy-enter_0.45s_ease_both] mx-auto max-w-[1240px] px-4 pb-16 pt-8 sm:px-8 lg:pt-12">
        <Link
          to={customer ? "/bookings" : "/"}
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#087e83] hover:underline"
        >
          <ArrowLeft size={16} />{" "}
          {customer ? "Đặt phòng của tôi" : "Về trang chủ"}
        </Link>
        <header className="relative isolate overflow-hidden rounded-[28px] bg-[#103c42] px-6 py-9 text-white sm:px-10 sm:py-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-[#102d35] via-[#14545a] to-[#087e83]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-28 -z-10 h-96 w-96 rounded-full border border-white/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 -top-16 -z-10 h-72 w-72 rounded-full border border-white/15"
          />
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#e9c899]">
            <Ticket size={17} /> SeeYAHH! / Your stay
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Tra cứu đặt phòng
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-7 text-white/80 sm:text-base">
            Mọi thông tin về kỳ nghỉ của bạn, tại một nơi. Tra cứu đơn đặt phòng
            nhanh chóng bằng mã xác nhận và email.
          </p>
        </header>

        <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)] lg:gap-8">
          <div className="min-w-0 space-y-5">
            <form
              onSubmit={handleSubmit}
              aria-busy={loading}
              className="rounded-[24px] border border-[#e0e8e7] bg-white p-5 shadow-sm sm:p-7"
            >
              <div className="mb-6 flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#e9f4f2] text-[#087e83]">
                  <Search size={22} />
                </span>
                <div>
                  <h2 className="text-lg font-bold">Tìm đơn đặt phòng</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Thông tin trên email xác nhận của bạn
                  </p>
                </div>
              </div>
              <div className="space-y-5">
                <label className="block text-sm font-semibold">
                  Mã đặt phòng
                  <span className="relative mt-2 block">
                    <Ticket
                      size={19}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#087e83]"
                    />
                    <input
                      name="code"
                      value={form.code}
                      onChange={handleChange}
                      placeholder="HTL-20261120-ABC123"
                      className={`${inputClass} uppercase placeholder:normal-case`}
                      required
                      disabled={loading}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </span>
                </label>
                <label className="block text-sm font-semibold">
                  Email đặt phòng
                  <span className="relative mt-2 block">
                    <Mail
                      size={19}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#087e83]"
                    />
                    <input
                      name="email"
                      type="email"
                      value={form.email}
                      onChange={handleChange}
                      placeholder="ban@example.com"
                      className={inputClass}
                      required
                      disabled={loading}
                      autoComplete="email"
                    />
                  </span>
                </label>
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    <AlertCircle size={18} className="shrink-0" />
                    {error}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#087e83] px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#09666b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087e83] disabled:cursor-wait disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 size={19} className="animate-spin" />
                  ) : (
                    <Search size={18} />
                  )}
                  {loading ? "Đang tra cứu..." : "Tra cứu đặt phòng"}
                  {!loading && <ArrowRight size={17} />}
                </button>
              </div>
              <p className="mt-5 flex items-start gap-2 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
                <ShieldCheck size={17} className="shrink-0 text-[#087e83]" /> Sử
                dụng đúng mã và email đã đăng ký khi đặt phòng để xem thông tin.
              </p>
            </form>
            <aside className="rounded-[24px] border border-[#e0e8e7] bg-white p-5 sm:p-6">
              <h3 className="font-bold">Bạn cần hỗ trợ?</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Mã đặt phòng có trong email xác nhận. Nếu chưa tìm thấy, hãy
                kiểm tra cả thư rác hoặc liên hệ khách sạn.
              </p>
              {customer ? (
                <Link
                  to="/bookings"
                  className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#087e83] hover:underline"
                >
                  Xem đặt phòng của tôi <ArrowRight size={15} />
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#087e83] hover:underline"
                >
                  Đăng nhập tài khoản <ArrowRight size={15} />
                </Link>
              )}
            </aside>
          </div>

          <div className="min-w-0" aria-live="polite" aria-busy={loading}>
            {loading ? (
              <section className="flex min-h-[420px] flex-col items-center justify-center rounded-[24px] border border-[#e0e8e7] bg-white p-8 text-center">
                <Loader2 size={36} className="animate-spin text-[#087e83]" />
                <h2 className="mt-5 text-lg font-bold">
                  Đang tìm thông tin đặt phòng
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  Vui lòng đợi trong giây lát.
                </p>
              </section>
            ) : booking ? (
              <section className="overflow-hidden rounded-[24px] border border-[#e0e8e7] bg-white shadow-sm">
                <div className="relative flex min-h-[200px] items-end overflow-hidden bg-[#103c42] sm:min-h-[230px]">
                  {booking.hotel?.images?.[0]?.url ? (
                    <img
                      src={getImageUrl(booking.hotel.images[0].url)}
                      alt={booking.hotel.name || "Khách sạn"}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <Hotel
                      size={72}
                      className="absolute right-8 top-10 text-white/25"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#102d35] via-[#102d35]/50 to-transparent" />
                  <div className="relative w-full p-5 text-white sm:p-7">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e9c899]">
                      Thông tin kỳ nghỉ
                    </p>
                    <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
                      {booking.hotel?.name || "Khách sạn"}
                    </h2>
                  </div>
                </div>
                <div className="p-5 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
                    <div>
                      <p className="text-xs text-slate-500">Mã đặt phòng</p>
                      <p className="mt-1 break-all text-sm font-bold tracking-wide text-[#087e83]">
                        {booking.bookingCode}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold ${cancelled ? "bg-red-50 text-red-700" : pending ? "bg-amber-50 text-amber-800" : "bg-[#e9f4f2] text-[#087e83]"}`}
                    >
                      <StatusIcon size={15} />
                      {BOOKING_STATUS_LABELS[booking.status] ?? booking.status}
                    </span>
                  </div>
                  <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl bg-[#f1f6f5] p-4 sm:p-5">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs text-slate-500">
                        <CalendarDays size={15} className="text-[#087e83]" />{" "}
                        Nhận phòng
                      </p>
                      <p className="mt-2 text-base font-bold sm:text-xl">
                        {formatDate(booking.checkIn)}
                      </p>
                    </div>
                    <ArrowRight size={18} className="text-[#087e83]" />
                    <div className="text-right">
                      <p className="flex items-center justify-end gap-1.5 text-xs text-slate-500">
                        <CalendarDays size={15} className="text-[#087e83]" />{" "}
                        Trả phòng
                      </p>
                      <p className="mt-2 text-base font-bold sm:text-xl">
                        {formatDate(booking.checkOut)}
                      </p>
                    </div>
                  </div>
                  <h3 className="mt-6 text-base font-bold">
                    Chi tiết đặt phòng
                  </h3>
                  <dl className="mt-1 divide-y divide-slate-100">
                    <Row
                      icon={BedDouble}
                      label="Loại phòng"
                      value={`${booking.roomType?.name || "—"} × ${booking.rooms}`}
                    />
                    <Row
                      icon={Users}
                      label="Số khách"
                      value={
                        (booking.guests?.adults ?? 0) +
                        (booking.guests?.children ?? 0)
                      }
                    />
                    <Row
                      icon={Users}
                      label="Người nhận phòng"
                      value={booking.guestName || "—"}
                    />
                    <Row
                      icon={CreditCard}
                      label="Thanh toán"
                      value={`${PAYMENT_METHOD_LABELS[booking.payment?.method] ?? "—"} · ${PAYMENT_STATUS_LABELS[booking.paymentStatus] ?? booking.paymentStatus ?? "—"}`}
                    />
                    {booking.discount > 0 && (
                      <Row
                        icon={Ticket}
                        label="Giảm giá"
                        value={`${booking.couponCode || ""} · -${formatMoney(booking.discount)}`}
                      />
                    )}
                  </dl>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#103c42] p-5 text-white">
                    <div>
                      <p className="text-xs text-white/75">
                        Tổng tiền đặt phòng
                      </p>
                      <p className="mt-1 text-xs text-white/60">
                        Theo thông tin đơn đặt phòng
                      </p>
                    </div>
                    <p className="text-2xl font-bold tracking-tight text-[#e9c899]">
                      {formatMoney(booking.totalAmount)}
                    </p>
                  </div>
                  <p className="mt-5 text-xs leading-6 text-slate-500">
                    {customer
                      ? "Quản lý các đơn đặt phòng của bạn tại trang Đặt phòng của tôi."
                      : "Cần hủy hoặc thay đổi đơn? Vui lòng liên hệ khách sạn hoặc đăng nhập bằng tài khoản đã đặt phòng."}
                  </p>
                  <Link
                    to={customer ? "/bookings" : "/login"}
                    className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#087e83] hover:underline"
                  >
                    {customer ? "Quay lại đặt phòng của tôi" : "Đăng nhập"}
                    <ArrowRight size={16} />
                  </Link>
                </div>
              </section>
            ) : (
              <section className="flex min-h-[420px] flex-col items-center justify-center rounded-[24px] border border-dashed border-[#cbdcda] bg-white/70 p-7 text-center sm:p-12">
                <div className="relative grid h-24 w-24 place-items-center rounded-[28px] bg-[#e9f4f2] text-[#087e83]">
                  <Ticket size={46} strokeWidth={1.3} />
                  <span className="absolute -bottom-2 -right-2 grid h-10 w-10 place-items-center rounded-full border-4 border-white bg-[#087e83] text-white">
                    <Search size={19} />
                  </span>
                </div>
                <p className="mt-7 text-xs font-bold uppercase tracking-[0.16em] text-[#087e83]">
                  Chi tiết đặt phòng
                </p>
                <h2 className="mt-2 text-xl font-bold">
                  {error
                    ? "Chưa tìm được đơn đặt phòng"
                    : "Kỳ nghỉ của bạn bắt đầu tại đây"}
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-6 text-slate-500">
                  {error
                    ? "Hãy kiểm tra lại mã đặt phòng và email rồi thử lại."
                    : "Nhập thông tin ở biểu mẫu tra cứu để xem khách sạn, lịch nhận trả phòng, trạng thái và thông tin thanh toán."}
                </p>
                <div className="mt-7 flex flex-wrap justify-center gap-2 text-xs text-slate-500">
                  {["Lịch lưu trú", "Thông tin phòng", "Thanh toán"].map(
                    (label) => (
                      <span
                        key={label}
                        className="rounded-full border border-[#e0e8e7] bg-white px-3 py-2"
                      >
                        {label}
                      </span>
                    ),
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default BookingLookup;
