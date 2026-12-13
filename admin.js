/* ==========================================================================
   ELROOMEY TRAVEL — ADMIN ANALYTICS DASHBOARD ENGINE
   ========================================================================== */

(() => {
    const DEFAULT_BACKEND_URL = "https://script.google.com/macros/s/AKfycbxzsWdIp4op1b5Xx2XoChXaXDb8uY7XT5rE-FhBbiEPFysTdbGWb2_H5vnwFAWt4PRO/exec";
    const SESSION_KEY = "elr_admin_session";
    const ENDPOINT_KEY = "elr_backend_url";

    const MONTH_NAMES = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    const WEEKDAY_ORDER = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
    const JS_DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const VALID_STATUSES = ["Baru", "Dikonfirmasi", "Selesai", "Dibatalkan"];

    const TAB_META = {
        overview: {
            title: "Overview Bisnis",
            subtitle: "Ringkasan performa operasional, penumpang, dan keuangan El-Roomey Travel"
        },
        bookings: {
            title: "Data Booking",
            subtitle: "Kelola status perjalanan, harga jual, dan biaya vendor secara terpisah dari data pelanggan"
        },
        passengers: {
            title: "Passenger Analytics",
            subtitle: "Analisis pertumbuhan penumpang bulanan, mingguan, hari terpadat, dan paket terfavorit"
        },
        routes: {
            title: "Route Analytics",
            subtitle: "Perbandingan popularitas rute, total penumpang, dan profitabilitas per rute"
        },
        seasonality: {
            title: "Seasonality Monitor",
            subtitle: "Analisis Peak, Normal, dan Low Season berbasis data historis Tanggal Keberangkatan El-Roomey"
        },
        financial: {
            title: "Financial Analytics",
            subtitle: "Analisis harga jual, biaya vendor, dan margin bersih dari perjalanan berstatus Selesai"
        },
        marketing: {
            title: "Marketing Analytics",
            subtitle: "Evaluasi sumber pelanggan berdasarkan kolom INFO TRAVEL"
        },
        reports: {
            title: "Monthly Reports",
            subtitle: "Pembuatan laporan bulanan manual oleh admin, validasi kelengkapan keuangan, arsip, dan ekspor PDF"
        },
        settings: {
            title: "Settings",
            subtitle: "Konfigurasi klasifikasi Seasonality, identitas bisnis, endpoint, dan keamanan akun"
        }
    };

    const state = {
        session: null,
        backendUrl: localStorage.getItem(ENDPOINT_KEY) || DEFAULT_BACKEND_URL,
        rawBookings: [],
        filteredBookings: [],
        monthlyReports: [],
        selectedReport: null,
        lastUpdated: null,
        settings: {
            peakRatioPct: 120,
            lowRatioPct: 80,
            minHistoryMonths: 3,
            businessName: "El-Roomey Travel"
        },
        charts: {}
    };

    /* ======================================================================
       1. INITIALIZATION & SERVER-VERIFIED AUTHENTICATION
       ====================================================================== */
    document.addEventListener("DOMContentLoaded", async () => {
        const hasDashboard = Boolean(document.getElementById("dashboardShell"));
        const hasLoginGate = Boolean(document.getElementById("loginGate"));

        if (hasLoginGate) {
            initLoginGate();
        }

        const session = readSession();
        if (session) {
            const verified = await verifyBackendSession(session.token);
            if (verified) {
                if (!hasDashboard) {
                    window.location.replace("admin.html");
                    return;
                }
                enterDashboard(session);
                return;
            }
            sessionStorage.removeItem(SESSION_KEY);
        }

        if (hasDashboard) {
            window.location.replace("admin-login.html");
            return;
        }
        showLoginGate();
    });

    function initLoginGate() {
        const backendInput = document.getElementById("loginBackendUrlInput");
        const passwordInput = document.getElementById("loginPassword");
        const toggleBtn = document.getElementById("togglePasswordBtn");
        const loginForm = document.getElementById("adminLoginForm");
        const submitBtn = document.getElementById("loginSubmitBtn");

        backendInput.value = state.backendUrl;

        toggleBtn.addEventListener("click", () => {
            const isPwd = passwordInput.type === "password";
            passwordInput.type = isPwd ? "text" : "password";
            toggleBtn.innerHTML = isPwd ? '<i class="fas fa-eye-slash"></i>' : '<i class="fas fa-eye"></i>';
        });

        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            hideLoginAlert();

            const username = document.getElementById("loginUsername").value.trim();
            const password = passwordInput.value;
            const endpoint = backendInput.value.trim() || DEFAULT_BACKEND_URL;

            if (!username || !password) {
                showLoginAlert("Username dan password wajib diisi.", "error");
                return;
            }

            state.backendUrl = endpoint;
            localStorage.setItem(ENDPOINT_KEY, endpoint);

            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memverifikasi di Server...';

            try {
                const res = await fetch(state.backendUrl, {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify({ action: "login", username, password })
                });
                const data = await res.json();
                if (!data || !data.ok || !data.token) {
                    throw new Error((data && data.error) || "Autentikasi gagal. Periksa username/password atau deployment Apps Script.");
                }

                const sessionObj = {
                    token: data.token,
                    username: data.username || username,
                    expiresAt: data.expiresAt || (Date.now() + 8 * 60 * 60 * 1000)
                };
                sessionStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
                passwordInput.value = "";
                if (!document.getElementById("dashboardShell")) {
                    window.location.replace("admin.html");
                    return;
                }
                enterDashboard(sessionObj);
            } catch (err) {
                showLoginAlert(err.message || "Gagal terhubung ke server Apps Script.", "error");
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<span>Masuk ke Dashboard</span> <i class="fas fa-arrow-right"></i>';
            }
        });
    }

    function showLoginGate() {
        const loginGate = document.getElementById("loginGate");
        const dashboardShell = document.getElementById("dashboardShell");
        if (loginGate) loginGate.style.display = "flex";
        if (dashboardShell) dashboardShell.style.display = "none";
    }

    async function enterDashboard(session) {
        state.session = session;
        const loginGate = document.getElementById("loginGate");
        const dashboardShell = document.getElementById("dashboardShell");
        if (loginGate) loginGate.style.display = "none";
        if (dashboardShell) dashboardShell.style.display = "flex";
        document.getElementById("adminUsernameDisplay").textContent = session.username || "Admin";
        document.getElementById("settingsBackendUrl").value = state.backendUrl;

        // Default bulan & tahun pada Monthly Reports = bulan sebelumnya
        initReportPeriodControls();

        if (!window.__elrDashboardBound) {
            bindNavigation();
            bindFilters();
            bindModals();
            bindReports();
            bindSettingsForms();
            window.__elrDashboardBound = true;
        }

        await Promise.all([loadSettings(), loadBookings(), loadMonthlyReports()]);
    }

    function readSession() {
        try {
            const raw = sessionStorage.getItem(SESSION_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !parsed.token || !parsed.expiresAt || Date.now() > parsed.expiresAt) {
                sessionStorage.removeItem(SESSION_KEY);
                return null;
            }
            return parsed;
        } catch (e) {
            return null;
        }
    }

    function clearSessionToLogin(message) {
        sessionStorage.removeItem(SESSION_KEY);
        state.session = null;
        if (document.getElementById("dashboardShell")) {
            window.location.replace("admin-login.html");
            return;
        }
        showLoginGate();
        if (message) showLoginAlert(message, "error");
    }

    async function apiPost(payload) {
        const res = await fetch(state.backendUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data && data.unauthorized) {
            clearSessionToLogin("Sesi berakhir atau tidak valid. Silakan login kembali.");
            throw new Error("Sesi berakhir.");
        }
        return data;
    }

    async function verifyBackendSession(token) {
        try {
            const res = await apiPost({ action: "verifySession", token });
            return Boolean(res && res.ok);
        } catch (e) {
            return false;
        }
    }

    async function handleLogout() {
        try {
            if (state.session && state.session.token) {
                await apiPost({ action: "logout", token: state.session.token });
            }
        } catch (e) {
            // Abaikan error jaringan saat logout
        }
        clearSessionToLogin();
    }

    function showLoginAlert(msg, type) {
        const box = document.getElementById("loginAlert");
        box.textContent = msg;
        box.className = "admin-alert " + (type === "success" ? "is-success" : "is-error");
        box.style.display = "block";
    }

    function hideLoginAlert() {
        document.getElementById("loginAlert").style.display = "none";
    }

    /* ======================================================================
       2. DATA LOADING & NORMALIZATION (ZERO DUMMY DATA)
       ====================================================================== */
    async function loadSettings() {
        try {
            const res = await apiPost({ action: "getSettings", token: state.session.token });
            if (res && res.ok && res.settings) {
                state.settings = Object.assign({}, state.settings, res.settings);
            }
        } catch (e) {
            // Gunakan default bila gagal
        }
        populateSettingsForm();
    }

    async function loadBookings() {
        hideGlobalAlert();
        const refreshBtn = document.getElementById("refreshDataBtn");
        if (refreshBtn) {
            refreshBtn.disabled = true;
            refreshBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memuat...';
        }

        try {
            const res = await apiPost({ action: "getBookings", token: state.session.token });
            if (!res || !res.ok) {
                throw new Error((res && res.error) || "Gagal membaca data dari Google Sheets.");
            }

            // Deduplikasi berdasarkan Booking ID unik
            const uniqueMap = new Map();
            (res.bookings || []).forEach((item) => {
                const id = String(item.bookingId || "").trim();
                if (!id || uniqueMap.has(id)) return;
                uniqueMap.set(id, normalizeBookingRecord(item));
            });

            state.rawBookings = Array.from(uniqueMap.values()).sort((a, b) => {
                return (b.departureDateIso || b.orderDateIso || "").localeCompare(a.departureDateIso || a.orderDateIso || "");
            });
            state.lastUpdated = res.lastUpdated || new Date().toISOString();

            updateSyncTimestamps();
            populateFilterOptions();
            applyFiltersAndRender();
        } catch (err) {
            if (err.message !== "Sesi berakhir.") {
                showGlobalAlert(err.message || "Gagal memuat data Google Sheets.");
            }
        } finally {
            if (refreshBtn) {
                refreshBtn.disabled = false;
                refreshBtn.innerHTML = '<i class="fas fa-rotate"></i> Refresh Data';
            }
        }
    }

    function normalizeBookingRecord(item) {
        const departureDateIso = parseDateOnly(item.tanggalKeberangkatan);
        const orderDateIso = parseDateOnly(item.timestamp);
        const effectiveDateIso = departureDateIso || orderDateIso;

        const origin = normalizeLocationLabel(item.alamatJemput);
        const dest = normalizeLocationLabel(item.alamatTujuan);
        const routeLabel = origin && dest
            ? `${origin} → ${dest}`
            : (item.alamatJemput || item.alamatTujuan || "Rute Belum Lengkap");

        // Marketing: kolom INFO TRAVEL, jika kosong -> "Tidak Diketahui" (tidak mengarang sumber)
        const rawSource = String(item.infoTravel || "").trim();
        const sourceLabel = rawSource || "Tidak Diketahui";

        const hargaJual = parseNullableNumber(item.hargaJual);
        const biayaVendor = parseNullableNumber(item.biayaVendor);
        const biayaOperasional = parseNullableNumber(item.biayaOperasional);
        const rawMargin = parseNullableNumber(item.margin);
        // Gunakan Margin dari ADMIN FINANCE; jangan anggap nilai kosong sebagai 0 (margin = Harga Jual - Biaya Vendor)
        const margin = rawMargin !== null
            ? rawMargin
            : (hargaJual !== null ? (hargaJual - (biayaVendor || 0)) : null);

        const statusKeuangan = String(item.statusKeuangan || "").trim();
        const statusBooking = VALID_STATUSES.includes(item.statusBooking) ? item.statusBooking : "Baru";

        return {
            ...item,
            departureDateIso,
            orderDateIso,
            effectiveDateIso,
            departureMonth: departureDateIso ? departureDateIso.slice(0, 7) : "",
            effectiveMonth: effectiveDateIso ? effectiveDateIso.slice(0, 7) : "",
            routeLabel,
            sourceLabel,
            jumlahPenumpang: Math.max(0, Number(item.jumlahPenumpang) || 0),
            paketTravel: String(item.paketTravel || "").trim() || "Tidak Diketahui",
            paketPerjalanan: String(item.paketPerjalanan || "").trim() || "Tidak Diketahui",
            hargaJual,
            biayaVendor,
            biayaOperasional,
            margin,
            statusKeuangan,
            statusBooking,
            riwayatPerubahan: Array.isArray(item.riwayatPerubahan) ? item.riwayatPerubahan : []
        };
    }

    function parseNullableNumber(v) {
        if (v === null || v === undefined || v === "") return null;
        const n = Number(v);
        return isNaN(n) ? null : n;
    }

    function parseDateOnly(raw) {
        if (!raw) return "";
        const str = String(raw).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

        const slashMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if (slashMatch) {
            return `${slashMatch[3]}-${slashMatch[2].padStart(2, "0")}-${slashMatch[1].padStart(2, "0")}`;
        }

        const d = new Date(str);
        if (!isNaN(d.getTime())) {
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, "0");
            const day = String(d.getDate()).padStart(2, "0");
            return `${y}-${m}-${day}`;
        }
        return "";
    }

    function parseYmdLocal(ymd) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(ymd || ""))) return null;
        const [y, m, d] = ymd.split("-").map(Number);
        return new Date(y, m - 1, d);
    }

    function toYmdLocal(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }

    function normalizeLocationLabel(rawText) {
        const text = String(rawText || "").trim();
        if (!text) return "";
        const lower = text.toLowerCase();
        if (lower.includes("juanda")) return "Bandara Juanda";
        if (lower.includes("malang kabupaten") || lower.includes("kab. malang") || lower.includes("kabupaten malang") || lower.includes("kab malang")) return "Malang Kabupaten";
        if (lower.includes("malang")) return "Malang Kota";
        if (lower.includes("batu")) return "Batu Kota";
        if (lower.includes("surabaya")) return "Surabaya Kota";
        if (lower.includes("kediri")) return "Kediri Kota";
        if (lower.includes("pandaan") || lower.includes("pasuruan")) return "Pasuruan Pandaan";
        return text.length > 28 ? text.slice(0, 28) + "..." : text;
    }

    /* ======================================================================
       3. NAVIGATION & GLOBAL FILTERS
       ====================================================================== */
    function bindNavigation() {
        const navItems = document.querySelectorAll(".nav-item[data-tab]");
        const sidebar = document.getElementById("adminSidebar");
        const backdrop = document.getElementById("sidebarBackdrop");
        const mobileBtn = document.getElementById("mobileMenuBtn");

        const closeMobileSidebar = () => {
            sidebar.classList.remove("open");
            backdrop.classList.remove("open");
        };

        navItems.forEach((btn) => {
            btn.addEventListener("click", () => {
                const tabId = btn.getAttribute("data-tab");
                navItems.forEach((n) => n.classList.remove("active"));
                btn.classList.add("active");

                document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
                const target = document.getElementById("tab-" + tabId);
                if (target) target.classList.add("active");

                const meta = TAB_META[tabId] || { title: "Dashboard", subtitle: "" };
                const titleEl = document.getElementById("headerPageTitle");
                titleEl.textContent = meta.title;
                if (titleEl.nextElementSibling) {
                    titleEl.nextElementSibling.textContent = meta.subtitle;
                }
                closeMobileSidebar();
            });
        });

        mobileBtn.addEventListener("click", () => {
            sidebar.classList.toggle("open");
            backdrop.classList.toggle("open");
        });
        backdrop.addEventListener("click", closeMobileSidebar);

        document.getElementById("logoutNavBtn").addEventListener("click", handleLogout);
        document.getElementById("refreshDataBtn").addEventListener("click", async () => {
            await Promise.all([loadBookings(), loadMonthlyReports()]);
        });
    }

    function bindFilters() {
        const presetEl = document.getElementById("filterPeriodPreset");
        presetEl.addEventListener("change", () => {
            const isCustom = presetEl.value === "custom";
            document.getElementById("filterStartWrap").style.display = isCustom ? "flex" : "none";
            document.getElementById("filterEndWrap").style.display = isCustom ? "flex" : "none";
            applyFiltersAndRender();
        });

        ["filterStartDate", "filterEndDate", "filterRoute", "filterStatus", "filterSource"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener("change", applyFiltersAndRender);
        });

        document.getElementById("resetFilterBtn").addEventListener("click", () => {
            presetEl.value = "all";
            document.getElementById("filterStartWrap").style.display = "none";
            document.getElementById("filterEndWrap").style.display = "none";
            document.getElementById("filterStartDate").value = "";
            document.getElementById("filterEndDate").value = "";
            document.getElementById("filterRoute").value = "all";
            document.getElementById("filterStatus").value = "all";
            document.getElementById("filterSource").value = "all";
            applyFiltersAndRender();
        });

        document.getElementById("bookingSearchInput").addEventListener("input", renderDataBooking);
        document.getElementById("bookingFinanceFilter").addEventListener("change", renderDataBooking);
        document.getElementById("seasonCalendarMonthSelect").addEventListener("change", renderSeasonCalendar);
    }

    function populateFilterOptions() {
        const routes = new Set();
        const sources = new Set();
        state.rawBookings.forEach((b) => {
            if (b.routeLabel) routes.add(b.routeLabel);
            if (b.sourceLabel) sources.add(b.sourceLabel);
        });
        fillSelect("filterRoute", Array.from(routes).sort(), "Semua Rute");
        fillSelect("filterSource", Array.from(sources).sort(), "Semua Sumber");
    }

    function fillSelect(id, items, defaultLabel) {
        const sel = document.getElementById(id);
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = `<option value="all">${defaultLabel}</option>`;
        items.forEach((item) => {
            const opt = document.createElement("option");
            opt.value = item;
            opt.textContent = item;
            sel.appendChild(opt);
        });
        if (items.includes(prev)) sel.value = prev;
    }

    function getFilterDateRange(preset) {
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (preset === "today") {
            const s = toYmdLocal(today);
            return { start: s, end: s };
        }
        if (preset === "this_week") {
            const day = today.getDay(); // 0=Minggu, 1=Senin
            const diffToMonday = day === 0 ? -6 : 1 - day;
            const mon = new Date(today);
            mon.setDate(today.getDate() + diffToMonday);
            const sun = new Date(mon);
            sun.setDate(mon.getDate() + 6);
            return { start: toYmdLocal(mon), end: toYmdLocal(sun) };
        }
        if (preset === "this_month") {
            const first = new Date(today.getFullYear(), today.getMonth(), 1);
            const last = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            return { start: toYmdLocal(first), end: toYmdLocal(last) };
        }
        if (preset === "prev_month") {
            const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
            const last = new Date(today.getFullYear(), today.getMonth(), 0);
            return { start: toYmdLocal(first), end: toYmdLocal(last) };
        }
        if (preset === "this_year") {
            return { start: `${today.getFullYear()}-01-01`, end: `${today.getFullYear()}-12-31` };
        }
        if (preset === "custom") {
            return {
                start: document.getElementById("filterStartDate").value || "",
                end: document.getElementById("filterEndDate").value || ""
            };
        }
        return { start: "", end: "" };
    }

    function applyFiltersAndRender() {
        const preset = document.getElementById("filterPeriodPreset").value;
        const { start, end } = getFilterDateRange(preset);
        const route = document.getElementById("filterRoute").value;
        const status = document.getElementById("filterStatus").value;
        const source = document.getElementById("filterSource").value;

        state.filteredBookings = state.rawBookings.filter((b) => {
            if (start || end) {
                if (!b.effectiveDateIso) return false;
                if (start && b.effectiveDateIso < start) return false;
                if (end && b.effectiveDateIso > end) return false;
            }
            if (route !== "all" && b.routeLabel !== route) return false;
            if (status !== "all" && b.statusBooking !== status) return false;
            if (source !== "all" && b.sourceLabel !== source) return false;
            return true;
        });

        renderOverview();
        renderDataBooking();
        renderPassengerAnalytics();
        renderRouteAnalytics();
        renderSeasonalityMonitor();
        renderFinancialAnalytics();
        renderMarketingAnalytics();
        updateReportValidationBanner();
    }

    /* ======================================================================
       4. SHARED FINANCIAL & AGGREGATION HELPERS
       ====================================================================== */
    function isFinanceComplete(b) {
        return b.hargaJual !== null;
    }

    function computeStatusFinancials(list) {
        let totalBooking = list.length;
        let totalPenumpang = 0;
        let selesaiCount = 0;
        let completeSelesaiCount = 0;
        let baruCount = 0;
        let dikonfirmasiCount = 0;
        let batalCount = 0;

        let actualSell = 0;
        let actualCost = 0;
        let actualOpsCost = 0;
        let actualMargin = 0;

        let potentialSell = 0;

        list.forEach((b) => {
            totalPenumpang += b.jumlahPenumpang;
            if (b.statusBooking === "Selesai") {
                selesaiCount += 1;
                if (isFinanceComplete(b)) {
                    completeSelesaiCount += 1;
                    const vendor = b.biayaVendor || 0;
                    const ops = b.biayaOperasional || 0;
                    actualSell += b.hargaJual;
                    actualCost += vendor;
                    actualOpsCost += ops;
                    actualMargin += (b.margin !== null ? b.margin : (b.hargaJual - vendor));
                }
            } else if (b.statusBooking === "Dibatalkan") {
                batalCount += 1;
            } else {
                if (b.statusBooking === "Dikonfirmasi") dikonfirmasiCount += 1;
                else baruCount += 1;
                if (b.hargaJual !== null) potentialSell += b.hargaJual;
            }
        });

        return {
            totalBooking,
            totalPenumpang,
            selesaiCount,
            completeSelesaiCount,
            baruCount,
            dikonfirmasiCount,
            batalCount,
            actualSell,
            actualCost,
            actualOpsCost,
            actualMargin,
            potentialSell,
            avgSell: completeSelesaiCount > 0 ? Math.round(actualSell / completeSelesaiCount) : 0,
            avgMargin: completeSelesaiCount > 0 ? Math.round(actualMargin / completeSelesaiCount) : 0
        };
    }

    function getIsoWeekKey(ymd) {
        const d = parseYmdLocal(ymd);
        if (!d) return "";
        const temp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        const dayNum = temp.getUTCDay() || 7;
        temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((temp - yearStart) / 86400000) + 1) / 7);
        return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
    }

    /* ======================================================================
       5. RENDER MODULES
       ====================================================================== */
    // --- 5.1 OVERVIEW ---
    function renderOverview() {
        const list = state.filteredBookings;
        const m = computeStatusFinancials(list);

        document.getElementById("kpiTotalBooking").textContent = formatNumber(m.totalBooking);
        document.getElementById("kpiBookingBreakdown").textContent =
            `${m.baruCount} baru • ${m.dikonfirmasiCount} dikonfirmasi • ${m.batalCount} batal`;
        document.getElementById("kpiTotalPenumpang").textContent = formatNumber(m.totalPenumpang);
        document.getElementById("kpiPerjalananSelesai").textContent = formatNumber(m.selesaiCount);
        document.getElementById("kpiTotalOmzet").textContent = formatRupiah(m.actualSell);
        document.getElementById("kpiPotensiNote").textContent = `Potensi permintaan aktif: ${formatRupiah(m.potentialSell)}`;
        document.getElementById("kpiTotalBiayaVendor").textContent = formatRupiah(m.actualCost);
        const opsEl = document.getElementById("kpiTotalBiayaOperasional");
        if (opsEl) opsEl.textContent = formatRupiah(m.actualOpsCost);
        document.getElementById("kpiTotalMargin").textContent = formatRupiah(m.actualMargin);
        const marginPct = m.actualSell > 0 ? ((m.actualMargin / m.actualSell) * 100).toFixed(1) : "0.0";
        document.getElementById("kpiMarginPctSub").textContent = `Margin rate ${marginPct}% dari omzet selesai`;
        document.getElementById("kpiAvgHargaJual").textContent = formatRupiah(m.avgSell);
        document.getElementById("kpiAvgMargin").textContent = formatRupiah(m.avgMargin);

        document.getElementById("ovStatusBaru").textContent = formatNumber(m.baruCount);
        document.getElementById("ovStatusDikonfirmasi").textContent = formatNumber(m.dikonfirmasiCount);
        document.getElementById("ovStatusSelesai").textContent = formatNumber(m.selesaiCount);
        document.getElementById("ovStatusDibatalkan").textContent = formatNumber(m.batalCount);

        // Monthly aggregation
        const monthMap = new Map();
        list.forEach((b) => {
            if (!b.effectiveMonth) return;
            if (!monthMap.has(b.effectiveMonth)) {
                monthMap.set(b.effectiveMonth, {
                    ym: b.effectiveMonth,
                    baru: 0,
                    dikonfirmasi: 0,
                    selesai: 0,
                    dibatalkan: 0,
                    omzet: 0,
                    biaya: 0,
                    biayaOps: 0,
                    margin: 0
                });
            }
            const bucket = monthMap.get(b.effectiveMonth);
            if (b.statusBooking === "Selesai") {
                bucket.selesai += 1;
                if (isFinanceComplete(b)) {
                    const vendor = b.biayaVendor || 0;
                    const ops = b.biayaOperasional || 0;
                    bucket.omzet += b.hargaJual;
                    bucket.biaya += vendor;
                    bucket.biayaOps += ops;
                    bucket.margin += (b.margin !== null ? b.margin : (b.hargaJual - vendor));
                }
            } else if (b.statusBooking === "Dibatalkan") {
                bucket.dibatalkan += 1;
            } else if (b.statusBooking === "Dikonfirmasi") {
                bucket.dikonfirmasi += 1;
            } else {
                bucket.baru += 1;
            }
        });

        const buckets = Array.from(monthMap.values()).sort((a, b) => a.ym.localeCompare(b.ym));
        const labels = buckets.map((b) => formatMonthLabel(b.ym));
        const hasCompleted = buckets.some((b) => b.selesai > 0);

        toggleEmptyChart("emptyOverviewFinance", !hasCompleted);
        renderChart("chartOverviewFinance", "bar", {
            labels,
            datasets: [
                { label: "Pendapatan (Harga Jual)", data: buckets.map((b) => b.omzet), backgroundColor: "#1b3b6f", borderRadius: 5 },
                { label: "Biaya Vendor (Rp)", data: buckets.map((b) => b.biaya), backgroundColor: "#94a3b8", borderRadius: 5 },
                { label: "Biaya Operasional (Rp)", data: buckets.map((b) => b.biayaOps), backgroundColor: "#cbd5e1", borderRadius: 5 },
                { label: "Margin (Rp)", data: buckets.map((b) => b.margin), type: "line", borderColor: "#2563eb", backgroundColor: "rgba(37,99,235,0.12)", tension: 0.3, fill: false }
            ]
        });

        toggleEmptyChart("emptyOverviewBookings", buckets.length === 0);
        renderChart("chartOverviewBookings", "bar", {
            labels,
            datasets: [
                { label: "Selesai", data: buckets.map((b) => b.selesai), backgroundColor: "#16a34a", stack: "st" },
                { label: "Dikonfirmasi", data: buckets.map((b) => b.dikonfirmasi), backgroundColor: "#2563eb", stack: "st" },
                { label: "Baru", data: buckets.map((b) => b.baru), backgroundColor: "#f59e0b", stack: "st" },
                { label: "Dibatalkan", data: buckets.map((b) => b.dibatalkan), backgroundColor: "#ef4444", stack: "st" }
            ]
        }, {
            scales: {
                x: { stacked: true, ticks: { color: "#475569" }, grid: { display: false } },
                y: { stacked: true, beginAtZero: true, ticks: { color: "#475569" }, grid: { color: "#e2e8f0" } }
            }
        });
    }

    // --- 5.2 DATA BOOKING ---
    function renderDataBooking() {
        const query = (document.getElementById("bookingSearchInput").value || "").trim().toLowerCase();
        const finFilter = document.getElementById("bookingFinanceFilter").value;

        const list = state.filteredBookings.filter((b) => {
            const hasFin = b.hargaJual !== null;
            if (finFilter === "unfilled" && hasFin) return false;
            if (finFilter === "filled" && !hasFin) return false;
            if (!query) return true;
            return (
                b.bookingId.toLowerCase().includes(query) ||
                b.namaPemesan.toLowerCase().includes(query) ||
                b.noWhatsapp.toLowerCase().includes(query) ||
                b.routeLabel.toLowerCase().includes(query) ||
                b.kodePesawat.toLowerCase().includes(query)
            );
        });

        document.getElementById("bookingCountLabel").textContent =
            `${formatNumber(list.length)} data ditampilkan • Perubahan status & keuangan disimpan ke tab ADMIN FINANCE`;

        const tbody = document.getElementById("bookingRecordsBody");
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="12" class="empty-state">Tidak ada data booking yang sesuai filter.</td></tr>';
            return;
        }

        tbody.innerHTML = list.map((b) => {
            const sellText = b.hargaJual !== null ? formatRupiah(b.hargaJual) : '<span style="color:var(--warning);font-weight:600;">Belum diisi</span>';
            const costText = b.biayaVendor !== null ? formatRupiah(b.biayaVendor) : "-";
            const vendorNote = b.namaVendor ? `<div style="font-size:0.72rem;color:var(--text-muted);">${escapeHtml(b.namaVendor)}</div>` : "";
            const opsCostText = b.biayaOperasional !== null ? formatRupiah(b.biayaOperasional) : "-";
            const marginText = b.margin !== null
                ? `<strong style="color:${b.margin >= 0 ? "var(--success)" : "var(--danger)"}">${formatRupiah(b.margin)}</strong>`
                : "-";
            const finStatusNote = b.statusKeuangan && b.statusKeuangan !== b.statusBooking
                ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(b.statusKeuangan)}</div>`
                : "";

            return `
                <tr>
                    <td><code>${escapeHtml(b.bookingId)}</code></td>
                    <td class="num-cell">
                        <strong>${escapeHtml(b.tanggalKeberangkatan || "-")}</strong>
                        <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(b.jamPenjemputan || "")}</div>
                    </td>
                    <td>
                        <strong>${escapeHtml(b.namaPemesan || "-")}</strong>
                        <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(b.noWhatsapp || "-")}</div>
                    </td>
                    <td>${escapeHtml(b.routeLabel)}</td>
                    <td class="num-cell">${b.jumlahPenumpang} org</td>
                    <td>
                        ${escapeHtml(b.paketTravel)}
                        <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(b.paketPerjalanan)}</div>
                    </td>
                    <td>
                        <select class="inline-status-select" onchange="window.__elrQuickStatus('${escapeJs(b.bookingId)}', this.value, this)">
                            ${VALID_STATUSES.map((st) => `<option value="${st}" ${st === b.statusBooking ? "selected" : ""}>${st}</option>`).join("")}
                        </select>
                        ${finStatusNote}
                    </td>
                    <td class="num-cell">${sellText}</td>
                    <td class="num-cell">${costText}${vendorNote}</td>
                    <td class="num-cell">${opsCostText}</td>
                    <td class="num-cell">${marginText}</td>
                    <td>
                        <div style="display:flex;gap:6px;">
                            <button type="button" class="btn-primary btn-sm" onclick="window.__elrOpenFinanceModal('${escapeJs(b.bookingId)}')">
                                <i class="fas fa-pen"></i> Keuangan
                            </button>
                            <button type="button" class="btn-outline btn-sm" onclick="window.__elrOpenDetail('${escapeJs(b.bookingId)}')">
                                Detail
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    // --- 5.3 PASSENGER ANALYTICS ---
    function renderPassengerAnalytics() {
        const list = state.filteredBookings;
        const totalPax = list.reduce((s, b) => s + b.jumlahPenumpang, 0);
        const avgPax = list.length > 0 ? (totalPax / list.length).toFixed(1) : "0";

        const monthMap = new Map();
        const weekMap = new Map();
        const weekdayMap = new Map(WEEKDAY_ORDER.map((d) => [d, { pax: 0, bookings: 0 }]));
        const paketMap = new Map();
        const paketOnlyCounts = new Map();

        list.forEach((b) => {
            const dep = b.departureDateIso;
            if (dep) {
                const ym = dep.slice(0, 7);
                if (!monthMap.has(ym)) monthMap.set(ym, { ym, bookings: 0, pax: 0 });
                monthMap.get(ym).bookings += 1;
                monthMap.get(ym).pax += b.jumlahPenumpang;

                const wk = getIsoWeekKey(dep);
                if (wk) {
                    if (!weekMap.has(wk)) weekMap.set(wk, { wk, pax: 0, bookings: 0 });
                    weekMap.get(wk).pax += b.jumlahPenumpang;
                    weekMap.get(wk).bookings += 1;
                }

                const dObj = parseYmdLocal(dep);
                if (dObj) {
                    const dayName = JS_DAY_NAMES[dObj.getDay()];
                    if (weekdayMap.has(dayName)) {
                        weekdayMap.get(dayName).pax += b.jumlahPenumpang;
                        weekdayMap.get(dayName).bookings += 1;
                    }
                }
            }

            const pKey = `${b.paketTravel}|||${b.paketPerjalanan}`;
            if (!paketMap.has(pKey)) {
                paketMap.set(pKey, { paketTravel: b.paketTravel, paketPerjalanan: b.paketPerjalanan, bookings: 0, pax: 0, completed: 0, omzet: 0 });
            }
            const pk = paketMap.get(pKey);
            pk.bookings += 1;
            pk.pax += b.jumlahPenumpang;
            if (b.statusBooking === "Selesai") {
                pk.completed += 1;
                if (isFinanceComplete(b)) {
                    pk.omzet += b.hargaJual;
                }
            }

            paketOnlyCounts.set(b.paketTravel, (paketOnlyCounts.get(b.paketTravel) || 0) + 1);
        });

        const topDay = Array.from(weekdayMap.entries()).sort((a, b) => b[1].pax - a[1].pax)[0];
        const topPaket = Array.from(paketOnlyCounts.entries()).sort((a, b) => b[1] - a[1])[0];

        document.getElementById("paxTotal").textContent = formatNumber(totalPax);
        document.getElementById("paxAvg").textContent = avgPax;
        document.getElementById("paxBusiestDay").textContent = topDay && topDay[1].pax > 0 ? topDay[0] : "-";
        document.getElementById("paxBusiestDaySub").textContent = topDay && topDay[1].pax > 0
            ? `${formatNumber(topDay[1].pax)} penumpang (${topDay[1].bookings} booking)`
            : "Belum ada data tanggal keberangkatan";
        document.getElementById("paxTopPaket").textContent = topPaket ? topPaket[0] : "-";
        document.getElementById("paxTopPaketSub").textContent = topPaket ? `${formatNumber(topPaket[1])} booking` : "0 booking";

        const months = Array.from(monthMap.values()).sort((a, b) => a.ym.localeCompare(b.ym));
        toggleEmptyChart("emptyPaxMonthly", months.length === 0);
        renderChart("chartPaxMonthly", "line", {
            labels: months.map((m) => formatMonthLabel(m.ym)),
            datasets: [{
                label: "Jumlah Penumpang",
                data: months.map((m) => m.pax),
                borderColor: "#2563eb",
                backgroundColor: "rgba(37, 99, 235, 0.14)",
                fill: true,
                tension: 0.35
            }]
        });

        toggleEmptyChart("emptyBookingsMonthly", months.length === 0);
        renderChart("chartBookingsMonthly", "bar", {
            labels: months.map((m) => formatMonthLabel(m.ym)),
            datasets: [{
                label: "Jumlah Booking",
                data: months.map((m) => m.bookings),
                backgroundColor: "#0c1e3a",
                borderRadius: 6
            }]
        });

        const weeks = Array.from(weekMap.values()).sort((a, b) => a.wk.localeCompare(b.wk));
        toggleEmptyChart("emptyPaxWeekly", weeks.length === 0);
        renderChart("chartPaxWeekly", "bar", {
            labels: weeks.map((w) => w.wk),
            datasets: [{
                label: "Penumpang per Minggu",
                data: weeks.map((w) => w.pax),
                backgroundColor: "#3b82f6",
                borderRadius: 5
            }]
        });

        const hasWeekday = Array.from(weekdayMap.values()).some((v) => v.pax > 0);
        toggleEmptyChart("emptyPaxWeekday", !hasWeekday);
        renderChart("chartPaxWeekday", "bar", {
            labels: WEEKDAY_ORDER,
            datasets: [
                { label: "Penumpang", data: WEEKDAY_ORDER.map((d) => weekdayMap.get(d).pax), backgroundColor: "#2563eb", borderRadius: 5 },
                { label: "Booking", data: WEEKDAY_ORDER.map((d) => weekdayMap.get(d).bookings), backgroundColor: "#93c5fd", borderRadius: 5 }
            ]
        });

        const paketRows = Array.from(paketMap.values()).sort((a, b) => b.bookings - a.bookings);
        const tbody = document.getElementById("paketPopularityBody");
        if (paketRows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada data paket perjalanan pada periode ini.</td></tr>';
            return;
        }
        tbody.innerHTML = paketRows.map((p) => `
            <tr>
                <td><strong>${escapeHtml(p.paketTravel)}</strong></td>
                <td>${escapeHtml(p.paketPerjalanan)}</td>
                <td class="num-cell">${formatNumber(p.bookings)}</td>
                <td class="num-cell">${formatNumber(p.pax)} org</td>
                <td class="num-cell">${formatNumber(p.completed)}</td>
                <td class="num-cell"><strong>${formatRupiah(p.omzet)}</strong></td>
            </tr>
        `).join("");
    }

    // --- 5.4 ROUTE ANALYTICS ---
    function renderRouteAnalytics() {
        const list = state.filteredBookings;
        const map = new Map();

        list.forEach((b) => {
            if (!map.has(b.routeLabel)) {
                map.set(b.routeLabel, {
                    route: b.routeLabel,
                    bookings: 0,
                    completed: 0,
                    cancelled: 0,
                    pax: 0,
                    omzet: 0,
                    biaya: 0,
                    margin: 0,
                    paketCounts: {}
                });
            }
            const r = map.get(b.routeLabel);
            r.bookings += 1;
            r.pax += b.jumlahPenumpang;
            r.paketCounts[b.paketTravel] = (r.paketCounts[b.paketTravel] || 0) + 1;

            if (b.statusBooking === "Selesai") {
                r.completed += 1;
                if (isFinanceComplete(b)) {
                    const vendor = b.biayaVendor || 0;
                    const ops = b.biayaOperasional || 0;
                    r.omzet += b.hargaJual;
                    r.biaya += vendor;
                    r.margin += (b.margin !== null ? b.margin : (b.hargaJual - vendor));
                }
            } else if (b.statusBooking === "Dibatalkan") {
                r.cancelled += 1;
            }
        });

        const byBookings = Array.from(map.values()).sort((a, b) => b.bookings - a.bookings);
        const byPax = [...byBookings].sort((a, b) => b.pax - a.pax);

        toggleEmptyChart("emptyRoutePopularity", byBookings.length === 0);
        renderChart("chartRoutePopularity", "bar", {
            labels: byBookings.slice(0, 10).map((r) => r.route),
            datasets: [{ label: "Total Booking", data: byBookings.slice(0, 10).map((r) => r.bookings), backgroundColor: "#0c1e3a", borderRadius: 6 }]
        }, { indexAxis: "y" });

        toggleEmptyChart("emptyRoutePassengers", byPax.length === 0);
        renderChart("chartRoutePassengers", "bar", {
            labels: byPax.slice(0, 10).map((r) => r.route),
            datasets: [{ label: "Total Penumpang", data: byPax.slice(0, 10).map((r) => r.pax), backgroundColor: "#2563eb", borderRadius: 6 }]
        }, { indexAxis: "y" });

        const tbody = document.getElementById("routePerformanceBody");
        if (byBookings.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" class="empty-state">Belum ada data rute pada periode terpilih.</td></tr>';
            return;
        }

        tbody.innerHTML = byBookings.map((r) => {
            const topPaket = Object.entries(r.paketCounts).sort((a, b) => b[1] - a[1])[0];
            return `
                <tr>
                    <td><strong>${escapeHtml(r.route)}</strong></td>
                    <td class="num-cell">${formatNumber(r.bookings)}</td>
                    <td class="num-cell">${formatNumber(r.completed)}</td>
                    <td class="num-cell">${formatNumber(r.cancelled)}</td>
                    <td class="num-cell">${formatNumber(r.pax)} org</td>
                    <td class="num-cell">${formatRupiah(r.omzet)}</td>
                    <td class="num-cell">${formatRupiah(r.biaya)}</td>
                    <td class="num-cell"><strong style="color:${r.margin >= 0 ? "var(--blue-600)" : "var(--danger)"}">${formatRupiah(r.margin)}</strong></td>
                    <td>${topPaket ? escapeHtml(topPaket[0]) : "-"}</td>
                </tr>
            `;
        }).join("");
    }

    // --- 5.5 SEASONALITY MONITOR (BERBASIS TANGGAL KEBERANGKATAN) ---
    function renderSeasonalityMonitor() {
        // Seasonality selalu menganalisis seluruh data historis berdasarkan TANGGAL KEBERANGKATAN
        const validDeps = state.rawBookings.filter((b) => Boolean(b.departureDateIso));
        const cfg = state.settings;

        document.getElementById("seasonMethodInfo").innerHTML =
            `<strong>Metode Klasifikasi Historis El-Roomey:</strong> Menggunakan <strong>Tanggal Keberangkatan</strong> (${formatNumber(validDeps.length)} dari ${formatNumber(state.rawBookings.length)} booking memiliki tanggal keberangkatan valid). ` +
            `Peak Season jika penumpang bulan &ge; <strong>${cfg.peakRatioPct}%</strong> dari rata-rata historis; Low Season jika &le; <strong>${cfg.lowRatioPct}%</strong>; Normal Season di antaranya (minimal ${cfg.minHistoryMonths} bulan historis untuk baseline penuh).`;

        const monthMap = new Map();
        const dayMap = new Map();
        validDeps.forEach((b) => {
            const ym = b.departureMonth;
            if (!monthMap.has(ym)) monthMap.set(ym, { ym, bookings: 0, pax: 0 });
            monthMap.get(ym).bookings += 1;
            monthMap.get(ym).pax += b.jumlahPenumpang;

            const d = b.departureDateIso;
            if (!dayMap.has(d)) dayMap.set(d, { date: d, bookings: 0, pax: 0 });
            dayMap.get(d).bookings += 1;
            dayMap.get(d).pax += b.jumlahPenumpang;
        });

        const months = Array.from(monthMap.values()).sort((a, b) => a.ym.localeCompare(b.ym));
        const histCount = months.length;
        const histAvgPax = histCount > 0 ? months.reduce((s, m) => s + m.pax, 0) / histCount : 0;

        document.getElementById("seasonHistAvg").textContent = histAvgPax.toFixed(1) + " pnp";
        document.getElementById("seasonHistCount").textContent = `${histCount} bulan data keberangkatan tersedia`;

        // MoM & YoY Comparison
        const currMonthObj = months[months.length - 1] || null;
        const prevMonthObj = months.length > 1 ? months[months.length - 2] : null;
        if (currMonthObj && prevMonthObj) {
            const momPct = prevMonthObj.pax > 0 ? ((currMonthObj.pax - prevMonthObj.pax) / prevMonthObj.pax) * 100 : null;
            document.getElementById("seasonMomValue").textContent = momPct !== null
                ? `${momPct >= 0 ? "+" : ""}${momPct.toFixed(1)}%`
                : `${currMonthObj.pax} pnp`;
            document.getElementById("seasonMomSub").textContent =
                `${formatMonthLabel(currMonthObj.ym)} (${currMonthObj.pax} pnp) vs ${formatMonthLabel(prevMonthObj.ym)} (${prevMonthObj.pax} pnp)`;
        } else {
            document.getElementById("seasonMomValue").textContent = "-";
            document.getElementById("seasonMomSub").textContent = "Minimal 2 bulan keberangkatan untuk perbandingan MoM";
        }

        if (currMonthObj) {
            const [y, m] = currMonthObj.ym.split("-");
            const lastYearYm = `${Number(y) - 1}-${m}`;
            const lastYearObj = monthMap.get(lastYearYm);
            if (lastYearObj) {
                const yoyPct = lastYearObj.pax > 0 ? ((currMonthObj.pax - lastYearObj.pax) / lastYearObj.pax) * 100 : null;
                document.getElementById("seasonYoyValue").textContent = yoyPct !== null
                    ? `${yoyPct >= 0 ? "+" : ""}${yoyPct.toFixed(1)}%`
                    : `${currMonthObj.pax} pnp`;
                document.getElementById("seasonYoySub").textContent =
                    `${formatMonthLabel(currMonthObj.ym)} (${currMonthObj.pax} pnp) vs ${formatMonthLabel(lastYearYm)} (${lastYearObj.pax} pnp)`;
            } else {
                document.getElementById("seasonYoyValue").textContent = "N/A";
                document.getElementById("seasonYoySub").textContent = `Data ${formatMonthLabel(lastYearYm)} belum tersedia`;
            }
        } else {
            document.getElementById("seasonYoyValue").textContent = "-";
            document.getElementById("seasonYoySub").textContent = "Belum ada data keberangkatan";
        }

        // Classify months
        const classified = months.map((m) => {
            const ratioPct = histAvgPax > 0 ? (m.pax / histAvgPax) * 100 : 100;
            let cls = "Normal Season";
            let badgeClass = "season-normal";
            if (histCount < cfg.minHistoryMonths) {
                cls = "Normal Season (Historis Terbatas)";
            } else if (ratioPct >= cfg.peakRatioPct) {
                cls = "Peak Season";
                badgeClass = "season-peak";
            } else if (ratioPct <= cfg.lowRatioPct) {
                cls = "Low Season";
                badgeClass = "season-low";
            }
            return { ...m, ratioPct, cls, badgeClass };
        });

        toggleEmptyChart("emptySeasonalityTrend", classified.length === 0);
        renderChart("chartSeasonalityTrend", "line", {
            labels: classified.map((m) => formatMonthLabel(m.ym)),
            datasets: [
                {
                    label: "Penumpang (Tgl Keberangkatan)",
                    data: classified.map((m) => m.pax),
                    borderColor: "#2563eb",
                    backgroundColor: "rgba(37, 99, 235, 0.14)",
                    fill: true,
                    tension: 0.35
                },
                {
                    label: "Rata-rata Historis",
                    data: classified.map(() => Number(histAvgPax.toFixed(1))),
                    borderColor: "#94a3b8",
                    borderDash: [6, 4],
                    pointRadius: 0
                }
            ]
        });

        const tbody = document.getElementById("seasonMonthlyBody");
        if (classified.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Belum ada data keberangkatan untuk diklasifikasikan.</td></tr>';
        } else {
            tbody.innerHTML = classified.map((m) => `
                <tr>
                    <td><strong>${formatMonthLabel(m.ym)}</strong></td>
                    <td class="num-cell">${formatNumber(m.bookings)}</td>
                    <td class="num-cell">${formatNumber(m.pax)} org</td>
                    <td class="num-cell">${m.ratioPct.toFixed(1)}%</td>
                    <td><span class="status-badge ${m.badgeClass}">${escapeHtml(m.cls)}</span></td>
                </tr>
            `).join("");
        }

        // Populate calendar selector & render calendar
        const calSelect = document.getElementById("seasonCalendarMonthSelect");
        const prevSel = calSelect.value;
        calSelect.innerHTML = "";
        if (months.length === 0) {
            const now = new Date();
            const fallbackYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
            const opt = document.createElement("option");
            opt.value = fallbackYm;
            opt.textContent = formatMonthLabel(fallbackYm);
            calSelect.appendChild(opt);
        } else {
            months.slice().reverse().forEach((m) => {
                const opt = document.createElement("option");
                opt.value = m.ym;
                opt.textContent = formatMonthLabel(m.ym);
                calSelect.appendChild(opt);
            });
            if (months.some((m) => m.ym === prevSel)) calSelect.value = prevSel;
        }
        renderSeasonCalendar();

        // High & low demand summary
        const highLowEl = document.getElementById("seasonHighLowSummary");
        const daysArr = Array.from(dayMap.values()).sort((a, b) => b.pax - a.pax);
        if (daysArr.length === 0) {
            highLowEl.innerHTML = '<div class="empty-state">Belum ada data keberangkatan harian.</div>';
        } else {
            const topDays = daysArr.slice(0, 5);
            const lowDays = daysArr.slice(-5).reverse();
            const sortedMonths = [...classified].sort((a, b) => b.pax - a.pax);
            const topMonth = sortedMonths[0];
            const lowMonth = sortedMonths[sortedMonths.length - 1];

            highLowEl.innerHTML = `
                <div style="display:grid;gap:14px;">
                    <div class="method-box" style="background:#f8fafc;border-color:var(--border-color);">
                        <div style="margin-bottom:6px;"><strong>Bulan Permintaan Tertinggi:</strong> ${escapeHtml(formatMonthLabel(topMonth.ym))} (${topMonth.pax} penumpang / ${topMonth.bookings} booking)</div>
                        <div><strong>Bulan Permintaan Terendah:</strong> ${escapeHtml(formatMonthLabel(lowMonth.ym))} (${lowMonth.pax} penumpang / ${lowMonth.bookings} booking)</div>
                    </div>
                    <div>
                        <h4 style="font-size:0.85rem;color:var(--navy-900);margin-bottom:6px;">Tanggal Keberangkatan Terpadat</h4>
                        <ul style="padding-left:18px;font-size:0.84rem;color:var(--text-secondary);">
                            ${topDays.map((d) => `<li><strong>${escapeHtml(d.date)}</strong>: ${d.pax} penumpang (${d.bookings} booking)</li>`).join("")}
                        </ul>
                    </div>
                    <div>
                        <h4 style="font-size:0.85rem;color:var(--navy-900);margin-bottom:6px;">Tanggal Keberangkatan Permintaan Rendah</h4>
                        <ul style="padding-left:18px;font-size:0.84rem;color:var(--text-secondary);">
                            ${lowDays.map((d) => `<li><strong>${escapeHtml(d.date)}</strong>: ${d.pax} penumpang (${d.bookings} booking)</li>`).join("")}
                        </ul>
                    </div>
                </div>
            `;
        }
    }

    function renderSeasonCalendar() {
        const ym = document.getElementById("seasonCalendarMonthSelect").value;
        const grid = document.getElementById("seasonCalendarGrid");
        if (!ym) {
            grid.innerHTML = "";
            return;
        }
        document.getElementById("calendarMonthLabel").textContent = `Kepadatan penumpang harian — ${formatMonthLabel(ym)}`;

        const [y, m] = ym.split("-").map(Number);
        const daysInMonth = new Date(y, m, 0).getDate();
        const firstDayJs = new Date(y, m - 1, 1).getDay(); // 0=Min..6=Sab
        const offset = firstDayJs === 0 ? 6 : firstDayJs - 1; // Senin=0

        const dayCounts = {};
        let maxPax = 0;
        state.rawBookings.forEach((b) => {
            if (b.departureMonth === ym && b.departureDateIso) {
                const dayNum = Number(b.departureDateIso.slice(8, 10));
                if (!dayCounts[dayNum]) dayCounts[dayNum] = { bookings: 0, pax: 0 };
                dayCounts[dayNum].bookings += 1;
                dayCounts[dayNum].pax += b.jumlahPenumpang;
                if (dayCounts[dayNum].pax > maxPax) maxPax = dayCounts[dayNum].pax;
            }
        });

        const headersHtml = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
            .map((d) => `<div class="calendar-weekday">${d}</div>`).join("");

        let cellsHtml = "";
        for (let i = 0; i < offset; i++) {
            cellsHtml += '<div class="calendar-day is-empty"></div>';
        }
        for (let day = 1; day <= daysInMonth; day++) {
            const info = dayCounts[day];
            let heat = "";
            if (info && maxPax > 0) {
                const ratio = info.pax / maxPax;
                if (ratio >= 0.7) heat = "heat-3";
                else if (ratio >= 0.35) heat = "heat-2";
                else heat = "heat-1";
            }
            cellsHtml += `
                <div class="calendar-day ${heat}" title="${info ? `${info.pax} penumpang, ${info.bookings} booking` : "Tidak ada keberangkatan"}">
                    <span class="day-num">${day}</span>
                    <span class="day-meta">${info ? `${info.pax} pnp (${info.bookings})` : "-"}</span>
                </div>
            `;
        }
        grid.innerHTML = headersHtml + cellsHtml;
    }

    // --- 5.6 FINANCIAL ANALYTICS ---
    function renderFinancialAnalytics() {
        const list = state.filteredBookings;
        const m = computeStatusFinancials(list);

        document.getElementById("finTotalSell").textContent = formatRupiah(m.actualSell);
        document.getElementById("finCompletedCount").textContent = `${formatNumber(m.selesaiCount)} perjalanan selesai`;
        document.getElementById("finTotalCost").textContent = formatRupiah(m.actualCost);
        const finOpsEl = document.getElementById("finTotalOpsCost");
        if (finOpsEl) finOpsEl.textContent = formatRupiah(m.actualOpsCost);
        document.getElementById("finTotalMargin").textContent = formatRupiah(m.actualMargin);
        const rate = m.actualSell > 0 ? ((m.actualMargin / m.actualSell) * 100).toFixed(1) : "0.0";
        document.getElementById("finMarginRate").textContent = `Margin rate: ${rate}%`;
        document.getElementById("finAvgMargin").textContent = formatRupiah(m.avgMargin);
        document.getElementById("finPendingSummary").textContent = `Potensi belum selesai: ${formatRupiah(m.potentialSell)}`;

        // Monthly actual comparison
        const completed = list.filter((b) => b.statusBooking === "Selesai" && isFinanceComplete(b));
        const monthMap = new Map();
        completed.forEach((b) => {
            if (!b.effectiveMonth) return;
            if (!monthMap.has(b.effectiveMonth)) {
                monthMap.set(b.effectiveMonth, { ym: b.effectiveMonth, sell: 0, cost: 0, ops: 0, margin: 0 });
            }
            const bucket = monthMap.get(b.effectiveMonth);
            const vendor = b.biayaVendor || 0;
            const ops = b.biayaOperasional || 0;
            bucket.sell += b.hargaJual;
            bucket.cost += vendor;
            bucket.ops += ops;
            bucket.margin += (b.margin !== null ? b.margin : (b.hargaJual - vendor));
        });
        const mArr = Array.from(monthMap.values()).sort((a, b) => a.ym.localeCompare(b.ym));

        toggleEmptyChart("emptyFinancialMonthly", mArr.length === 0);
        renderChart("chartFinancialMonthly", "bar", {
            labels: mArr.map((x) => formatMonthLabel(x.ym)),
            datasets: [
                { label: "Pendapatan (Harga Jual)", data: mArr.map((x) => x.sell), backgroundColor: "#0c1e3a", borderRadius: 5 },
                { label: "Biaya Vendor", data: mArr.map((x) => x.cost), backgroundColor: "#94a3b8", borderRadius: 5 },
                { label: "Biaya Operasional", data: mArr.map((x) => x.ops), backgroundColor: "#cbd5e1", borderRadius: 5 },
                { label: "Margin Bersih", data: mArr.map((x) => x.margin), backgroundColor: "#2563eb", borderRadius: 5 }
            ]
        });

        // Margin by Paket Travel
        const paketMap = new Map();
        completed.forEach((b) => {
            const p = b.paketTravel || "Tidak Diketahui";
            if (!paketMap.has(p)) paketMap.set(p, { paket: p, sell: 0, cost: 0, margin: 0 });
            const pk = paketMap.get(p);
            const vendor = b.biayaVendor || 0;
            const ops = b.biayaOperasional || 0;
            pk.sell += b.hargaJual;
            pk.cost += vendor;
            pk.margin += (b.margin !== null ? b.margin : (b.hargaJual - vendor));
        });
        const pArr = Array.from(paketMap.values()).sort((a, b) => b.margin - a.margin);

        toggleEmptyChart("emptyFinancialPaket", pArr.length === 0);
        renderChart("chartFinancialPaket", "bar", {
            labels: pArr.map((x) => x.paket),
            datasets: [
                { label: "Omzet Aktual (Rp)", data: pArr.map((x) => x.sell), backgroundColor: "#93c5fd", borderRadius: 5 },
                { label: "Margin Bersih (Rp)", data: pArr.map((x) => x.margin), backgroundColor: "#2563eb", borderRadius: 5 }
            ]
        });

        // Margin by Route table
        const routeMap = new Map();
        completed.forEach((b) => {
            if (!routeMap.has(b.routeLabel)) routeMap.set(b.routeLabel, { route: b.routeLabel, count: 0, sell: 0, cost: 0, ops: 0, margin: 0 });
            const r = routeMap.get(b.routeLabel);
            const vendor = b.biayaVendor || 0;
            const ops = b.biayaOperasional || 0;
            r.count += 1;
            r.sell += b.hargaJual;
            r.cost += vendor;
            r.ops += ops;
            r.margin += (b.margin !== null ? b.margin : (b.hargaJual - vendor));
        });
        const rArr = Array.from(routeMap.values()).sort((a, b) => b.margin - a.margin);
        const finRouteBody = document.getElementById("finRouteBody");
        if (rArr.length === 0) {
            finRouteBody.innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada perjalanan berstatus Selesai.</td></tr>';
        } else {
            finRouteBody.innerHTML = rArr.map((r) => `
                <tr>
                    <td><strong>${escapeHtml(r.route)}</strong></td>
                    <td class="num-cell">${r.count}</td>
                    <td class="num-cell">${formatRupiah(r.sell)}</td>
                    <td class="num-cell">${formatRupiah(r.cost)}</td>
                    <td class="num-cell">${formatRupiah(r.ops)}</td>
                    <td class="num-cell"><strong style="color:${r.margin >= 0 ? "var(--blue-600)" : "var(--danger)"}">${formatRupiah(r.margin)}</strong></td>
                </tr>
            `).join("");
        }

        // Status Split Table
        const selesaiAll = list.filter((b) => b.statusBooking === "Selesai");
        const selesaiComplete = selesaiAll.filter(isFinanceComplete);
        const selesaiIncompleteCount = selesaiAll.length - selesaiComplete.length;
        const buckets = [
            {
                label: selesaiIncompleteCount > 0
                    ? `Selesai (Aktual • ${selesaiIncompleteCount} belum lengkap dikecualikan)`
                    : "Selesai (Pendapatan Aktual)",
                badge: "status-selesai",
                items: selesaiAll,
                financeItems: selesaiComplete
            },
            {
                label: "Baru & Dikonfirmasi (Potensi)",
                badge: "status-dikonfirmasi",
                items: list.filter((b) => b.statusBooking === "Baru" || b.statusBooking === "Dikonfirmasi"),
                financeItems: list.filter((b) => (b.statusBooking === "Baru" || b.statusBooking === "Dikonfirmasi") && isFinanceComplete(b))
            },
            {
                label: "Dibatalkan (Tidak Dihitung)",
                badge: "status-dibatalkan",
                items: list.filter((b) => b.statusBooking === "Dibatalkan"),
                financeItems: []
            }
        ];
        document.getElementById("finStatusSplitBody").innerHTML = buckets.map((bk) => {
            const pax = bk.items.reduce((s, b) => s + b.jumlahPenumpang, 0);
            const sell = bk.financeItems.reduce((s, b) => s + b.hargaJual, 0);
            const cost = bk.financeItems.reduce((s, b) => s + (b.biayaVendor || 0), 0);
            const ops = bk.financeItems.reduce((s, b) => s + (b.biayaOperasional || 0), 0);
            const margin = bk.financeItems.reduce((s, b) => s + (b.margin !== null ? b.margin : (b.hargaJual - (b.biayaVendor || 0))), 0);
            return `
                <tr>
                    <td><span class="status-badge ${bk.badge}">${bk.label}</span></td>
                    <td class="num-cell">${formatNumber(bk.items.length)}</td>
                    <td class="num-cell">${formatNumber(pax)} org</td>
                    <td class="num-cell">${formatRupiah(sell)}</td>
                    <td class="num-cell">${formatRupiah(cost)}</td>
                    <td class="num-cell">${formatRupiah(ops)}</td>
                    <td class="num-cell"><strong>${formatRupiah(margin)}</strong></td>
                </tr>
            `;
        }).join("");
    }

    // --- 5.7 MARKETING ANALYTICS ---
    function renderMarketingAnalytics() {
        const list = state.filteredBookings;
        const total = list.length || 1;
        const map = new Map();

        list.forEach((b) => {
            if (!map.has(b.sourceLabel)) {
                map.set(b.sourceLabel, { source: b.sourceLabel, bookings: 0, pax: 0, completed: 0, omzet: 0, margin: 0 });
            }
            const s = map.get(b.sourceLabel);
            s.bookings += 1;
            s.pax += b.jumlahPenumpang;
            if (b.statusBooking === "Selesai") {
                s.completed += 1;
                if (isFinanceComplete(b)) {
                    s.omzet += b.hargaJual;
                    s.margin += (b.hargaJual - b.biayaVendor);
                }
            }
        });

        const arr = Array.from(map.values()).sort((a, b) => b.bookings - a.bookings);

        toggleEmptyChart("emptyMarketingVolume", arr.length === 0);
        renderChart("chartMarketingVolume", "bar", {
            labels: arr.map((a) => a.source),
            datasets: [
                { label: "Jumlah Booking", data: arr.map((a) => a.bookings), backgroundColor: "#0c1e3a", borderRadius: 5 },
                { label: "Jumlah Penumpang", data: arr.map((a) => a.pax), backgroundColor: "#3b82f6", borderRadius: 5 }
            ]
        });

        const hasRev = arr.some((a) => a.omzet > 0 || a.margin !== 0);
        toggleEmptyChart("emptyMarketingRevenue", !hasRev);
        renderChart("chartMarketingRevenue", "bar", {
            labels: arr.map((a) => a.source),
            datasets: [
                { label: "Omzet Aktual (Rp)", data: arr.map((a) => a.omzet), backgroundColor: "#1b3b6f", borderRadius: 5 },
                { label: "Margin Aktual (Rp)", data: arr.map((a) => a.margin), backgroundColor: "#2563eb", borderRadius: 5 }
            ]
        });

        const tbody = document.getElementById("marketingTableBody");
        if (arr.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="empty-state">Belum ada data sumber pelanggan pada periode ini.</td></tr>';
            return;
        }
        tbody.innerHTML = arr.map((s) => {
            const share = ((s.bookings / total) * 100).toFixed(1) + "%";
            const conv = s.bookings > 0 ? ((s.completed / s.bookings) * 100).toFixed(1) + "%" : "0.0%";
            return `
                <tr>
                    <td><strong>${escapeHtml(s.source)}</strong></td>
                    <td class="num-cell">${formatNumber(s.bookings)}</td>
                    <td class="num-cell">${share}</td>
                    <td class="num-cell">${formatNumber(s.pax)} org</td>
                    <td class="num-cell">${formatNumber(s.completed)}</td>
                    <td class="num-cell">${conv}</td>
                    <td class="num-cell">${formatRupiah(s.omzet)}</td>
                    <td class="num-cell"><strong style="color:var(--blue-600);">${formatRupiah(s.margin)}</strong></td>
                </tr>
            `;
        }).join("");
    }

    /* ======================================================================
       6. MONTHLY REPORTS (MANUAL GENERATE, VALIDATION, ARCHIVE, PDF EXPORT)
       ====================================================================== */
    function initReportPeriodControls() {
        const now = new Date();
        const prevM = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const yearSel = document.getElementById("reportYearSelect");
        const monthSel = document.getElementById("reportMonthSelect");
        if (!yearSel || !monthSel) return;

        const years = new Set([now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]);
        state.rawBookings.forEach((b) => {
            if (b.effectiveMonth && /^\d{4}-\d{2}$/.test(b.effectiveMonth)) {
                years.add(Number(b.effectiveMonth.slice(0, 4)));
            }
        });
        const sortedYears = Array.from(years).sort((a, b) => b - a);
        yearSel.innerHTML = sortedYears.map((y) => `<option value="${y}">${y}</option>`).join("");

        yearSel.value = String(prevM.getFullYear());
        monthSel.value = String(prevM.getMonth() + 1).padStart(2, "0");
        updateReportValidationBanner();
    }

    function getSelectedReportPeriod() {
        const y = document.getElementById("reportYearSelect")?.value || "";
        const m = document.getElementById("reportMonthSelect")?.value || "";
        return y && m ? `${y}-${m}` : "";
    }

    function updateReportValidationBanner() {
        const banner = document.getElementById("reportValidationBanner");
        if (!banner) return;
        const period = getSelectedReportPeriod();
        if (!period) {
            banner.style.display = "none";
            return;
        }

        const monthBookings = state.rawBookings.filter((b) => b.effectiveMonth === period);
        const completed = monthBookings.filter((b) => b.statusBooking === "Selesai");
        const incomplete = monthBookings.filter((b) => !isFinanceComplete(b));
        const incompleteSelesai = completed.filter((b) => !isFinanceComplete(b));
        const exists = state.monthlyReports.some((r) => r.period === period);

        banner.style.display = "block";
        if (monthBookings.length === 0) {
            banner.className = "admin-alert is-info";
            banner.innerHTML = `<strong>Periode ${escapeHtml(formatMonthLabel(period))}:</strong> Belum ada data booking tercatat pada periode ini.${exists ? " (Laporan arsip sudah tersedia)." : ""}`;
            return;
        }

        if (incomplete.length > 0) {
            banner.className = "admin-alert is-error";
            banner.innerHTML =
                `<strong>Peringatan Kelengkapan Data (${escapeHtml(formatMonthLabel(period))}):</strong> ` +
                `Terdapat <strong>${incomplete.length} dari ${monthBookings.length} booking</strong> yang belum memiliki Harga Jual atau Biaya Operasional lengkap` +
                `${incompleteSelesai.length > 0 ? ` (<strong>${incompleteSelesai.length}</strong> di antaranya berstatus <em>Selesai</em>)` : ""}. ` +
                `Data yang belum lengkap tidak akan dimasukkan ke perhitungan omzet dan margin final.` +
                `${exists ? " • <em>Arsip periode ini sudah ada.</em>" : ""}`;
        } else {
            banner.className = "admin-alert is-success";
            banner.innerHTML =
                `<strong>Data Lengkap (${escapeHtml(formatMonthLabel(period))}):</strong> Seluruh ${monthBookings.length} booking (${completed.length} Selesai) sudah memiliki Harga Jual dan Biaya Operasional.` +
                `${exists ? " • <em>Arsip periode ini sudah ada (dapat dilihat atau diperbarui).</em>" : ""}`;
        }
    }

    function showReportFeedback(msg, type) {
        const box = document.getElementById("reportActionFeedback");
        if (!box) return;
        box.textContent = msg;
        box.className = "admin-alert " + (type === "success" ? "is-success" : (type === "error" ? "is-error" : "is-info"));
        box.style.display = "block";
    }

    function bindReports() {
        document.getElementById("reportMonthSelect").addEventListener("change", updateReportValidationBanner);
        document.getElementById("reportYearSelect").addEventListener("change", updateReportValidationBanner);

        document.getElementById("generateReportBtn").addEventListener("click", async () => {
            if (!state.session || !state.session.token) {
                clearSessionToLogin("Sesi admin diperlukan untuk membuat laporan.");
                return;
            }
            const period = getSelectedReportPeriod();
            if (!/^\d{4}-\d{2}$/.test(period)) {
                showReportFeedback("Pilih bulan dan tahun laporan terlebih dahulu.", "error");
                return;
            }

            const btn = document.getElementById("generateReportBtn");
            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memeriksa Data...';

            try {
                const valRes = await apiPost({
                    action: "validateMonthlyReport",
                    token: state.session.token,
                    period
                });
                if (!valRes || !valRes.ok || !valRes.validation) {
                    throw new Error((valRes && valRes.error) || "Gagal memvalidasi kelengkapan data laporan.");
                }
                openReportConfirmModal(valRes.validation);
            } catch (err) {
                showReportFeedback(err.message || "Gagal memvalidasi periode laporan.", "error");
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-file-circle-plus"></i> Generate Report';
            }
        });

        document.getElementById("downloadReportPdfBtn").addEventListener("click", () => {
            if (state.selectedReport) exportReportToPdf(state.selectedReport);
        });
    }

    function openReportConfirmModal(v) {
        const modal = document.getElementById("reportConfirmModal");
        const body = document.getElementById("reportConfirmBody");
        const actions = document.getElementById("reportConfirmActions");
        const label = formatMonthLabel(v.period);

        const incompleteListHtml = (v.incompleteItems && v.incompleteItems.length > 0)
            ? `<div style="margin-top:10px;max-height:130px;overflow-y:auto;border:1px solid var(--border-color);border-radius:8px;padding:8px 10px;font-size:0.78rem;background:var(--bg-subtle);">
                ${v.incompleteItems.map((it) => {
                    const missing = [
                        it.missingHargaJual ? "Harga Jual kosong" : "",
                        it.missingBiayaVendor ? "Biaya Vendor kosong" : ""
                    ].filter(Boolean).join(" & ");
                    return `<div style="padding:3px 0;border-bottom:1px solid var(--border-color);"><code>${escapeHtml(it.bookingId)}</code> — ${escapeHtml(it.namaPemesan)} (<em>${escapeHtml(it.statusBooking)}</em>): <span style="color:var(--danger);">${escapeHtml(missing)}</span></div>`;
                }).join("")}
               </div>`
            : "";

        body.innerHTML = `
            <div class="detail-list" style="margin-bottom:14px;">
                <div class="detail-item"><span>Periode Laporan</span><strong>${escapeHtml(label)} (${escapeHtml(v.period)})</strong></div>
                <div class="detail-item"><span>Total Booking</span><strong>${formatNumber(v.totalBookings)} booking</strong></div>
                <div class="detail-item"><span>Perjalanan Selesai</span><strong>${formatNumber(v.completedCount)} (${formatNumber(v.completeCompletedCount)} lengkap)</strong></div>
                <div class="detail-item"><span>Booking Belum Lengkap</span><strong style="color:${v.incompleteCount > 0 ? "var(--danger)" : "var(--success)"}">${formatNumber(v.incompleteCount)} booking</strong></div>
            </div>
            ${v.incompleteCount > 0
                ? `<div class="admin-alert is-error"><strong>Peringatan:</strong> Terdapat <strong>${v.incompleteCount} booking</strong> yang belum memiliki Harga Jual atau Biaya Operasional${v.incompleteCompletedCount > 0 ? ` (${v.incompleteCompletedCount} berstatus Selesai)` : ""}. Nilai kosong tidak dianggap 0 dan tidak dimasukkan ke perhitungan omzet/margin final.${incompleteListHtml}</div>`
                : `<div class="admin-alert is-success">Seluruh booking pada periode ${escapeHtml(label)} memiliki kelengkapan Harga Jual dan Biaya Operasional.</div>`
            }
            ${v.alreadyExists
                ? `<div class="admin-alert is-info" style="margin-bottom:0;"><strong>Arsip Sudah Ada:</strong> Laporan untuk periode ${escapeHtml(label)} sudah tersimpan (dibuat oleh ${escapeHtml(v.existingGeneratedBy || "admin")}). Pilih apakah ingin melihat laporan yang ada atau memperbaruinya tanpa membuat duplikat.</div>`
                : ""
            }
        `;

        if (v.alreadyExists) {
            actions.innerHTML = `
                <button type="button" class="btn-outline" data-close-modal="reportConfirmModal" id="cancelReportModalBtn">Batal</button>
                <button type="button" class="btn-outline" id="viewExistingReportBtn"><i class="fas fa-eye"></i> Lihat Laporan yang Ada</button>
                <button type="button" class="btn-primary" id="confirmGenerateReportBtn"><i class="fas fa-rotate"></i> Perbarui Laporan</button>
            `;
            document.getElementById("viewExistingReportBtn").addEventListener("click", () => {
                modal.classList.remove("open");
                renderReportsArchive(v.period);
                showReportFeedback(`Menampilkan laporan arsip periode ${label} yang sudah ada.`, "info");
            });
            document.getElementById("confirmGenerateReportBtn").addEventListener("click", () => {
                executeGenerateReport(v.period, true);
            });
        } else {
            actions.innerHTML = `
                <button type="button" class="btn-outline" data-close-modal="reportConfirmModal" id="cancelReportModalBtn">Batal</button>
                <button type="button" class="btn-primary" id="confirmGenerateReportBtn"><i class="fas fa-check"></i> Lanjutkan Generate Report</button>
            `;
            document.getElementById("confirmGenerateReportBtn").addEventListener("click", () => {
                executeGenerateReport(v.period, false);
            });
        }

        document.getElementById("cancelReportModalBtn").addEventListener("click", () => {
            modal.classList.remove("open");
        });
        modal.classList.add("open");
    }

    async function executeGenerateReport(period, overwrite) {
        if (!state.session || !state.session.token) {
            clearSessionToLogin("Sesi berakhir. Silakan login kembali.");
            return;
        }
        const confirmBtn = document.getElementById("confirmGenerateReportBtn");
        if (confirmBtn) {
            confirmBtn.disabled = true;
            confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Membuat Laporan...';
        }

        try {
            const res = await apiPost({
                action: "generateMonthlyReport",
                token: state.session.token,
                period,
                overwrite
            });
            if (!res || !res.ok) {
                throw new Error((res && res.error) || "Gagal membuat laporan bulanan.");
            }

            document.getElementById("reportConfirmModal").classList.remove("open");
            await loadMonthlyReports(res.report ? res.report.period : period);
            showReportFeedback(
                overwrite
                    ? `Laporan periode ${formatMonthLabel(period)} berhasil diperbarui tanpa duplikat.`
                    : `Laporan periode ${formatMonthLabel(period)} berhasil dibuat dan diarsipkan.`,
                "success"
            );
        } catch (err) {
            showReportFeedback(err.message || "Gagal membuat laporan bulanan.", "error");
        } finally {
            if (confirmBtn) {
                confirmBtn.disabled = false;
                confirmBtn.innerHTML = overwrite ? "Perbarui Laporan" : "Lanjutkan Generate Report";
            }
        }
    }

    async function loadMonthlyReports(selectPeriod) {
        try {
            const res = await apiPost({ action: "getMonthlyReports", token: state.session.token });
            if (res && res.ok) {
                state.monthlyReports = res.reports || [];
                renderReportsArchive(selectPeriod);
                updateReportValidationBanner();
            }
        } catch (e) {
            document.getElementById("reportsArchiveList").innerHTML = '<div class="empty-state">Gagal memuat arsip laporan.</div>';
        }
    }

    function renderReportsArchive(selectPeriod) {
        const listEl = document.getElementById("reportsArchiveList");
        if (state.monthlyReports.length === 0) {
            listEl.innerHTML = '<div class="empty-state">Belum ada arsip laporan bulanan. Pilih bulan & tahun lalu tekan Generate Report.</div>';
            document.getElementById("downloadReportPdfBtn").disabled = true;
            return;
        }

        const targetPeriod = selectPeriod || (state.selectedReport && state.selectedReport.period) || state.monthlyReports[0].period;
        const found = state.monthlyReports.find((r) => r.period === targetPeriod) || state.monthlyReports[0];
        state.selectedReport = found;

        listEl.innerHTML = state.monthlyReports.map((r) => `
            <button type="button" class="archive-item ${r.period === found.period ? "active" : ""}" onclick="window.__elrSelectReport('${escapeJs(r.period)}')">
                <div class="archive-item-title">
                    <span>${escapeHtml(r.label || formatMonthLabel(r.period))}</span>
                    <span class="status-badge status-dikonfirmasi">${escapeHtml(r.period)}</span>
                </div>
                <div class="archive-item-sub">
                    ${formatNumber(r.totalBooking)} booking • Omzet ${formatRupiah(r.totalOmzet)}
                </div>
            </button>
        `).join("");

        renderSelectedReportDetail(found);
    }

    window.__elrSelectReport = function (period) {
        renderReportsArchive(period);
    };

    function renderSelectedReportDetail(r) {
        const view = document.getElementById("reportDetailView");
        document.getElementById("downloadReportPdfBtn").disabled = false;

        const comp = r.perbandinganBulanSebelumnya || {};
        const srcObj = r.sumberPelanggan || {};
        const srcRows = Object.entries(srcObj).map(([k, v]) => `
            <tr>
                <td><strong>${escapeHtml(k)}</strong></td>
                <td class="num-cell">${formatNumber(v.bookings || 0)}</td>
                <td class="num-cell">${formatNumber(v.passengers || 0)}</td>
                <td class="num-cell">${formatNumber(v.completed || 0)}</td>
                <td class="num-cell">${formatRupiah(v.omzet || 0)}</td>
                <td class="num-cell">${formatRupiah(v.margin || 0)}</td>
            </tr>
        `).join("");

        const fmtPct = (v) => (v === null || v === undefined) ? "-" : `${v >= 0 ? "+" : ""}${v}%`;
        const avgSell = r.rataRataHargaJual !== undefined ? r.rataRataHargaJual : 0;
        const avgMargin = r.rataRataMargin !== undefined ? r.rataRataMargin : 0;
        const incompleteCount = r.dataBelumLengkapCount || 0;
        const incompleteNote = r.catatanDataBelumLengkap || "Tidak ada catatan data belum lengkap.";

        view.innerHTML = `
            <div class="report-banner">
                <div>
                    <h3>Laporan Bisnis Bulanan — ${escapeHtml(r.label || formatMonthLabel(r.period))}</h3>
                    <p>Periode: ${escapeHtml(r.period)} • Dibuat oleh: ${escapeHtml(r.generatedBy || "-")} • ${escapeHtml(r.generatedAt ? new Date(r.generatedAt).toLocaleString("id-ID") : "-")}</p>
                </div>
                <span class="status-badge season-peak">${escapeHtml(r.statusMusim || "-")}</span>
            </div>

            <div class="kpi-grid-4" style="margin-bottom:16px;">
                <div class="kpi-card"><div class="kpi-label">1. Total Booking</div><div class="kpi-value">${formatNumber(r.totalBooking)}</div></div>
                <div class="kpi-card"><div class="kpi-label">2. Total Penumpang</div><div class="kpi-value">${formatNumber(r.totalPenumpang)}</div></div>
                <div class="kpi-card"><div class="kpi-label">3. Perjalanan Selesai</div><div class="kpi-value">${formatNumber(r.perjalananSelesai)}</div></div>
                <div class="kpi-card"><div class="kpi-label">4. Total Omzet (Selesai)</div><div class="kpi-value">${formatRupiah(r.totalOmzet)}</div></div>
                <div class="kpi-card"><div class="kpi-label">5. Biaya Operasional / Vendor</div><div class="kpi-value">${formatRupiah(r.totalBiayaVendor)}</div></div>
                <div class="kpi-card is-blue"><div class="kpi-label">6. Total Margin</div><div class="kpi-value" style="color:var(--blue-600);">${formatRupiah(r.totalMargin)}</div></div>
                <div class="kpi-card"><div class="kpi-label">7. Rata-rata Harga Jual</div><div class="kpi-value">${formatRupiah(avgSell)}</div></div>
                <div class="kpi-card"><div class="kpi-label">8. Rata-rata Margin / Booking</div><div class="kpi-value">${formatRupiah(avgMargin)}</div></div>
            </div>

            <div class="detail-list" style="margin-bottom:16px;padding:14px;background:var(--bg-subtle);border-radius:10px;border:1px solid var(--border-color);">
                <div class="detail-item"><span>9. Rute Paling Populer</span><strong>${escapeHtml(r.ruteTerpopuler || "-")}</strong></div>
                <div class="detail-item"><span>10. Hari Keberangkatan Tersibuk</span><strong>${escapeHtml(r.hariTerpadat || "-")}</strong></div>
                <div class="detail-item"><span>Rute Margin Tertinggi</span><strong>${escapeHtml(r.ruteMarginTertinggi || "-")}</strong></div>
                <div class="detail-item"><span>Status Musim</span><strong>${escapeHtml(r.statusMusim || "-")}</strong></div>
            </div>

            <h4 style="font-size:0.9rem;color:var(--navy-900);margin-bottom:8px;">11. Sumber Marketing (INFO TRAVEL)</h4>
            <div class="table-scroll" style="margin-bottom:16px;">
                <table class="admin-table">
                    <thead><tr><th>Sumber</th><th>Booking</th><th>Penumpang</th><th>Selesai</th><th>Omzet</th><th>Margin</th></tr></thead>
                    <tbody>${srcRows || '<tr><td colspan="6" class="empty-state">Tidak ada data sumber.</td></tr>'}</tbody>
                </table>
            </div>

            <h4 style="font-size:0.9rem;color:var(--navy-900);margin-bottom:8px;">12. Perbandingan dengan Bulan Sebelumnya (${escapeHtml(comp.prevPeriod || "-")})</h4>
            ${comp.hasPrevData
                ? `<div class="detail-list" style="margin-bottom:16px;padding:12px;background:var(--bg-subtle);border-radius:8px;">
                    <div class="detail-item"><span>Perubahan Booking</span><strong>${fmtPct(comp.deltaBookingPct)} (prev: ${formatNumber(comp.prevTotalBooking || 0)})</strong></div>
                    <div class="detail-item"><span>Perubahan Penumpang</span><strong>${fmtPct(comp.deltaPenumpangPct)} (prev: ${formatNumber(comp.prevTotalPenumpang || 0)})</strong></div>
                    <div class="detail-item"><span>Perubahan Omzet</span><strong>${fmtPct(comp.deltaOmzetPct)} (prev: ${formatRupiah(comp.prevTotalOmzet || 0)})</strong></div>
                    <div class="detail-item"><span>Perubahan Margin</span><strong>${fmtPct(comp.deltaMarginPct)} (prev: ${formatRupiah(comp.prevTotalMargin || 0)})</strong></div>
                   </div>`
                : `<div class="admin-alert is-info" style="margin-bottom:16px;">Data pembanding untuk bulan sebelumnya (${escapeHtml(comp.prevPeriod || "-")}) belum tersedia.</div>`
            }

            <div class="admin-alert ${incompleteCount > 0 ? "is-error" : "is-success"}" style="margin-bottom:14px;">
                <strong>13. Catatan Data Belum Lengkap (${formatNumber(incompleteCount)} booking):</strong><br>
                ${escapeHtml(incompleteNote)}
            </div>

            <div class="report-summary-box">
                <strong>Ringkasan Kondisi Bisnis:</strong><br>
                ${escapeHtml(r.ringkasanBisnis || "-")}
                ${r.seasonNote ? `<div style="margin-top:6px;font-size:0.8rem;color:var(--text-secondary);">${escapeHtml(r.seasonNote)}</div>` : ""}
            </div>
        `;
    }

    function exportReportToPdf(r) {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            window.print();
            return;
        }
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ unit: "pt", format: "a4" });
        const titleBrand = state.settings.businessName || "El-Roomey Travel";
        const comp = r.perbandinganBulanSebelumnya || {};
        const fmtPct = (v) => (v === null || v === undefined) ? "-" : `${v >= 0 ? "+" : ""}${v}%`;
        const prevComparisonText = comp.hasPrevData
            ? `Booking: ${fmtPct(comp.deltaBookingPct)} | Pax: ${fmtPct(comp.deltaPenumpangPct)} | Omzet: ${fmtPct(comp.deltaOmzetPct)} | Margin: ${fmtPct(comp.deltaMarginPct)}`
            : `Data bulan sebelumnya (${comp.prevPeriod || "-"}) belum tersedia`;

        // Navy Header Banner
        doc.setFillColor(12, 30, 58);
        doc.rect(0, 0, 595, 84, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(17);
        doc.text(`${titleBrand} — Laporan Bisnis Bulanan`, 40, 38);
        doc.setFontSize(11);
        doc.setTextColor(147, 197, 253);
        doc.text(`Periode: ${r.label || r.period} (${r.period})   |   Status Musim: ${r.statusMusim || "-"}`, 40, 60);

        // Main KPI & Operational Table
        doc.autoTable({
            startY: 102,
            head: [["Indikator Laporan Bulanan", "Nilai Aktual"]],
            body: [
                ["1. Total Booking", formatNumber(r.totalBooking)],
                ["2. Total Penumpang", formatNumber(r.totalPenumpang) + " Orang"],
                ["3. Total Perjalanan Selesai", formatNumber(r.perjalananSelesai)],
                ["4. Total Omzet (Selesai & Lengkap)", formatRupiah(r.totalOmzet)],
                ["5. Total Biaya Operasional / Vendor", formatRupiah(r.totalBiayaVendor)],
                ["6. Total Margin Bersih", formatRupiah(r.totalMargin)],
                ["7. Rata-rata Harga Jual per Booking", formatRupiah(r.rataRataHargaJual || 0)],
                ["8. Rata-rata Margin per Booking", formatRupiah(r.rataRataMargin || 0)],
                ["9. Rute Paling Populer", r.ruteTerpopuler || "-"],
                ["10. Hari Keberangkatan Tersibuk", r.hariTerpadat || "-"],
                ["12. Perbandingan Bulan Sebelumnya (" + (comp.prevPeriod || "-") + ")", prevComparisonText],
                ["13. Catatan Data Belum Lengkap", r.catatanDataBelumLengkap || "-"]
            ],
            headStyles: { fillColor: [37, 99, 235] },
            styles: { fontSize: 9, cellPadding: 5 }
        });

        // Customer Source Table
        const srcEntries = Object.entries(r.sumberPelanggan || {});
        doc.autoTable({
            startY: doc.lastAutoTable.finalY + 16,
            head: [["11. Sumber Marketing", "Booking", "Penumpang", "Selesai", "Omzet", "Margin"]],
            body: srcEntries.length > 0
                ? srcEntries.map(([k, v]) => [k, formatNumber(v.bookings || 0), formatNumber(v.passengers || 0), formatNumber(v.completed || 0), formatRupiah(v.omzet || 0), formatRupiah(v.margin || 0)])
                : [["Tidak ada data", "-", "-", "-", "-", "-"]],
            headStyles: { fillColor: [12, 30, 58] },
            styles: { fontSize: 9, cellPadding: 5 }
        });

        // Business Summary
        const summaryY = doc.lastAutoTable.finalY + 22;
        doc.setTextColor(15, 23, 42);
        doc.setFontSize(11);
        doc.text("Ringkasan Kondisi Bisnis", 40, summaryY);
        doc.setFontSize(9.5);
        doc.setTextColor(71, 85, 105);
        const lines = doc.splitTextToSize(r.ringkasanBisnis || "-", 515);
        doc.text(lines, 40, summaryY + 16);

        doc.save(`Laporan-Elroomey-${r.period}.pdf`);
    }

    /* ======================================================================
       7. MODALS & QUICK ACTIONS (ADMIN FINANCE + STATUS)
       ====================================================================== */
    function bindModals() {
        document.querySelectorAll("[data-close-modal]").forEach((btn) => {
            btn.addEventListener("click", () => {
                document.getElementById(btn.getAttribute("data-close-modal")).classList.remove("open");
            });
        });

        const sellEl = document.getElementById("finSellInput");
        const costEl = document.getElementById("finCostInput");
        const opsCostEl = document.getElementById("finOpsCostInput");
        const updatePreview = () => {
            const prevEl = document.getElementById("finMarginPreview");
            if (sellEl.value === "" || costEl.value === "") {
                prevEl.textContent = "Belum lengkap (isi Harga Jual & Biaya Vendor)";
                prevEl.style.color = "var(--warning)";
                return;
            }
            const sell = Number(sellEl.value);
            const cost = Number(costEl.value);
            const margin = sell - cost;
            prevEl.textContent = formatRupiah(margin);
            prevEl.style.color = margin >= 0 ? "var(--blue-600)" : "var(--danger)";
        };
        sellEl.addEventListener("input", updatePreview);
        costEl.addEventListener("input", updatePreview);
        if (opsCostEl) opsCostEl.addEventListener("input", updatePreview);

        document.getElementById("financeEditForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            const bookingId = document.getElementById("finBookingId").value;
            if (sellEl.value === "" || costEl.value === "") {
                alert("Harga Jual dan Biaya Vendor wajib diisi.");
                return;
            }
            const hargaJual = Number(sellEl.value);
            const namaVendor = (document.getElementById("finVendorNameInput")?.value || "").trim();
            const biayaVendor = Number(costEl.value);
            const biayaOperasional = opsCostEl && opsCostEl.value !== "" ? Number(opsCostEl.value) : "";
            const statusBooking = document.getElementById("finStatusSelect").value;
            const jenisKendaraan = document.getElementById("finVehicleInput").value.trim();
            const catatanAdmin = document.getElementById("finNoteInput").value.trim();
            const saveBtn = document.getElementById("saveFinanceBtn");

            if (!bookingId || isNaN(hargaJual) || hargaJual < 0 || isNaN(biayaVendor) || biayaVendor < 0) {
                alert("Masukkan nominal Harga Jual dan Biaya Vendor yang valid (>= 0).");
                return;
            }

            saveBtn.disabled = true;
            saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menyimpan...';

            try {
                const res = await apiPost({
                    action: "updateAdminFinance",
                    token: state.session.token,
                    bookingId,
                    hargaJual,
                    namaVendor,
                    biayaVendor,
                    biayaOperasional,
                    statusBooking,
                    jenisKendaraan,
                    catatanAdmin
                });
                if (!res || !res.ok) throw new Error((res && res.error) || "Gagal menyimpan ke ADMIN FINANCE.");

                const idx = state.rawBookings.findIndex((b) => b.bookingId === bookingId);
                if (idx !== -1) {
                    state.rawBookings[idx].hargaJual = res.hargaJual;
                    state.rawBookings[idx].namaVendor = res.namaVendor !== undefined ? res.namaVendor : namaVendor;
                    state.rawBookings[idx].biayaVendor = res.biayaVendor;
                    state.rawBookings[idx].biayaOperasional = res.biayaOperasional !== undefined ? res.biayaOperasional : null;
                    state.rawBookings[idx].margin = res.margin;
                    state.rawBookings[idx].statusBooking = res.statusBooking;
                    state.rawBookings[idx].statusKeuangan = res.statusKeuangan || res.statusBooking;
                    state.rawBookings[idx].jenisKendaraan = res.jenisKendaraan || state.rawBookings[idx].jenisKendaraan;
                    state.rawBookings[idx].catatanAdmin = res.catatanAdmin !== undefined ? res.catatanAdmin : catatanAdmin;
                    state.rawBookings[idx].riwayatPerubahan = res.riwayatPerubahan || [];
                }

                document.getElementById("financeModal").classList.remove("open");
                applyFiltersAndRender();
            } catch (err) {
                alert(err.message || "Gagal menyimpan data keuangan.");
            } finally {
                saveBtn.disabled = false;
                saveBtn.innerHTML = "Simpan ke ADMIN FINANCE";
            }
        });
    }

    window.__elrQuickStatus = async function (bookingId, newStatus, selectEl) {
        const idx = state.rawBookings.findIndex((b) => b.bookingId === bookingId);
        const prevStatus = idx !== -1 ? state.rawBookings[idx].statusBooking : "Baru";
        selectEl.disabled = true;

        try {
            const res = await apiPost({
                action: "updateBookingStatus",
                token: state.session.token,
                bookingId,
                statusBooking: newStatus
            });
            if (!res || !res.ok) throw new Error((res && res.error) || "Gagal memperbarui status.");
            if (idx !== -1) {
                state.rawBookings[idx].statusBooking = res.statusBooking;
                state.rawBookings[idx].statusKeuangan = res.statusKeuangan || res.statusBooking;
                state.rawBookings[idx].riwayatPerubahan = res.riwayatPerubahan || [];
            }
            applyFiltersAndRender();
        } catch (err) {
            selectEl.value = prevStatus;
            alert(err.message || "Gagal memperbarui status booking.");
        } finally {
            selectEl.disabled = false;
        }
    };

    window.__elrOpenFinanceModal = function (bookingId) {
        const b = state.rawBookings.find((x) => x.bookingId === bookingId);
        if (!b) return;

        document.getElementById("finBookingId").value = b.bookingId;
        document.getElementById("finBookingSummary").value = `${b.bookingId} — ${b.namaPemesan} (${b.routeLabel})`;
        document.getElementById("finSellInput").value = b.hargaJual !== null ? b.hargaJual : "";
        const vendorNameInput = document.getElementById("finVendorNameInput");
        if (vendorNameInput) vendorNameInput.value = b.namaVendor || "";
        document.getElementById("finCostInput").value = b.biayaVendor !== null ? b.biayaVendor : "";
        const opsInput = document.getElementById("finOpsCostInput");
        if (opsInput) opsInput.value = b.biayaOperasional !== null ? b.biayaOperasional : "";
        document.getElementById("finStatusSelect").value = b.statusBooking;
        document.getElementById("finVehicleInput").value = b.jenisKendaraan || "";
        document.getElementById("finNoteInput").value = b.catatanAdmin || "";
        document.getElementById("finSellInput").dispatchEvent(new Event("input"));

        const histEl = document.getElementById("finHistoryList");
        if (b.riwayatPerubahan && b.riwayatPerubahan.length > 0) {
            histEl.innerHTML = b.riwayatPerubahan.slice().reverse().map((h) => `
                <div style="padding:6px 0;border-bottom:1px solid var(--border-color);">
                    <strong>${escapeHtml(h.type || "UPDATE")}</strong> — Status: <strong>${escapeHtml(h.statusBooking || "-")}</strong>
                    ${h.hargaJual !== undefined ? ` | Jual: ${formatRupiah(h.hargaJual)} | Vendor: ${formatRupiah(h.biayaVendor || 0)} | Margin: ${formatRupiah(h.margin || 0)}` : ""}
                    <br><small>${escapeHtml(h.updatedAt || "")} • ${escapeHtml(h.updatedBy || "admin")}${h.note ? " — " + escapeHtml(h.note) : ""}</small>
                </div>
            `).join("");
        } else {
            histEl.textContent = "Belum ada riwayat perubahan.";
        }

        document.getElementById("financeModal").classList.add("open");
    };

    window.__elrOpenDetail = function (bookingId) {
        const b = state.rawBookings.find((x) => x.bookingId === bookingId);
        if (!b) return;
        document.getElementById("detailModalBody").innerHTML = `
            <div class="detail-item"><span>Booking ID</span><strong>${escapeHtml(b.bookingId)}</strong></div>
            <div class="detail-item"><span>Status Booking</span><strong>${escapeHtml(b.statusBooking)}</strong></div>
            <div class="detail-item"><span>Timestamp Order</span><strong>${escapeHtml(b.orderDateIso || "-")}</strong></div>
            <div class="detail-item"><span>Keberangkatan</span><strong>${escapeHtml(b.tanggalKeberangkatan || "-")} ${escapeHtml(b.jamPenjemputan || "")}</strong></div>
            <div class="detail-item"><span>Nama Pemesan</span><strong>${escapeHtml(b.namaPemesan || "-")}</strong></div>
            <div class="detail-item"><span>Nomor WhatsApp</span><strong>${escapeHtml(b.noWhatsapp || "-")}</strong></div>
            <div class="detail-item"><span>Kode Pesawat</span><strong>${escapeHtml(b.kodePesawat || "-")}</strong></div>
            <div class="detail-item"><span>Jumlah Penumpang</span><strong>${b.jumlahPenumpang} Orang</strong></div>
            <div class="detail-item"><span>Alamat Jemput</span><strong>${escapeHtml(b.alamatJemput || "-")}</strong></div>
            <div class="detail-item"><span>Alamat Tujuan</span><strong>${escapeHtml(b.alamatTujuan || "-")}</strong></div>
            <div class="detail-item"><span>Barang Bawaan</span><strong>${escapeHtml(b.barangBawaan || "-")}</strong></div>
            <div class="detail-item"><span>Paket Travel / Perjalanan</span><strong>${escapeHtml(b.paketTravel)} / ${escapeHtml(b.paketPerjalanan)}</strong></div>
            <div class="detail-item"><span>Info Travel</span><strong>${escapeHtml(b.sourceLabel)}</strong></div>
            <div class="detail-item"><span>Status Keuangan</span><strong>${escapeHtml(b.statusKeuangan || b.statusBooking || "-")}</strong></div>
            <div class="detail-item"><span>Nama Vendor</span><strong>${escapeHtml(b.namaVendor || "-")}</strong></div>
            <div class="detail-item"><span>Harga Jual / Vendor / Ops / Margin</span><strong>${b.hargaJual !== null ? formatRupiah(b.hargaJual) : "-"} / ${b.biayaVendor !== null ? formatRupiah(b.biayaVendor) : "-"} / ${b.biayaOperasional !== null ? formatRupiah(b.biayaOperasional) : "-"} / ${b.margin !== null ? formatRupiah(b.margin) : "-"}</strong></div>
            <div class="detail-item" style="grid-column:1/-1;"><span>Catatan Tambahan Pelanggan</span><strong>${escapeHtml(b.catatanTambahan || "-")}</strong></div>
        `;
        document.getElementById("detailModal").classList.add("open");
    };

    /* ======================================================================
       8. SETTINGS & CHARTS
       ====================================================================== */
    function bindSettingsForms() {
        document.getElementById("seasonSettingsForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            const settings = {
                businessName: document.getElementById("cfgBusinessName").value.trim(),
                peakRatioPct: Number(document.getElementById("cfgPeakRatio").value),
                lowRatioPct: Number(document.getElementById("cfgLowRatio").value),
                minHistoryMonths: Number(document.getElementById("cfgMinHistoryMonths").value)
            };
            try {
                const res = await apiPost({ action: "saveSettings", token: state.session.token, settings });
                if (res && res.ok) {
                    state.settings = res.settings;
                    renderSeasonalityMonitor();
                    alert("Pengaturan berhasil disimpan ke tab SETTINGS Google Sheets.");
                }
            } catch (err) {
                alert("Gagal menyimpan pengaturan: " + err.message);
            }
        });

        document.getElementById("backendSettingsForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            const newUrl = document.getElementById("settingsBackendUrl").value.trim();
            if (!newUrl) return;
            state.backendUrl = newUrl;
            localStorage.setItem(ENDPOINT_KEY, newUrl);
            await Promise.all([loadSettings(), loadBookings(), loadMonthlyReports()]);
        });

        document.getElementById("changePasswordForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            const currentPassword = document.getElementById("currentPasswordInput").value;
            const newPassword = document.getElementById("newPasswordInput").value;
            try {
                const res = await apiPost({
                    action: "changePassword",
                    token: state.session.token,
                    currentPassword,
                    newPassword
                });
                if (!res || !res.ok) throw new Error((res && res.error) || "Gagal mengubah password.");
                document.getElementById("changePasswordForm").reset();
                alert(res.message || "Password berhasil diperbarui.");
            } catch (err) {
                alert(err.message);
            }
        });
    }

    function populateSettingsForm() {
        document.getElementById("cfgBusinessName").value = state.settings.businessName || "El-Roomey Travel";
        document.getElementById("cfgPeakRatio").value = state.settings.peakRatioPct || 120;
        document.getElementById("cfgLowRatio").value = state.settings.lowRatioPct || 80;
        document.getElementById("cfgMinHistoryMonths").value = state.settings.minHistoryMonths || 3;
    }

    function toggleEmptyChart(emptyElId, isEmpty) {
        const el = document.getElementById(emptyElId);
        if (el) el.style.display = isEmpty ? "flex" : "none";
    }

    function renderChart(canvasId, type, data, extraOptions = {}) {
        const canvas = document.getElementById(canvasId);
        if (!canvas || typeof Chart === "undefined") return;
        if (state.charts[canvasId]) {
            state.charts[canvasId].destroy();
        }

        const baseOptions = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: "#475569", font: { family: "Outfit", size: 12 } } }
            },
            scales: type === "doughnut" || type === "pie" ? {} : {
                x: { ticks: { color: "#475569" }, grid: { display: false } },
                y: { ticks: { color: "#475569" }, grid: { color: "#e2e8f0" }, beginAtZero: true }
            }
        };

        state.charts[canvasId] = new Chart(canvas.getContext("2d"), {
            type,
            data,
            options: Object.assign(baseOptions, extraOptions)
        });
    }

    /* ======================================================================
       9. UTILITIES
       ====================================================================== */
    function updateSyncTimestamps() {
        const formatted = state.lastUpdated
            ? new Date(state.lastUpdated).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })
            : "-";
        const badge = document.getElementById("lastSyncBadge");
        const side = document.getElementById("sidebarSyncTime");
        if (badge) badge.querySelector("span").textContent = "Sinkron: " + formatted;
        if (side) side.textContent = "Sync: " + formatted;
    }

    function showGlobalAlert(msg) {
        const wrap = document.getElementById("globalAlertWrap");
        const el = document.getElementById("globalAlert");
        if (wrap && el) {
            el.textContent = msg;
            wrap.style.display = "block";
        }
    }

    function hideGlobalAlert() {
        const wrap = document.getElementById("globalAlertWrap");
        if (wrap) wrap.style.display = "none";
    }

    function formatRupiah(num) {
        const n = Number(num) || 0;
        const prefix = n < 0 ? "-Rp " : "Rp ";
        return prefix + Math.abs(Math.round(n)).toLocaleString("id-ID");
    }

    function formatNumber(num) {
        return (Number(num) || 0).toLocaleString("id-ID");
    }

    function formatMonthLabel(ym) {
        if (!ym || !ym.includes("-")) return ym || "-";
        const [y, m] = ym.split("-");
        const idx = parseInt(m, 10) - 1;
        return `${MONTH_NAMES[idx] || m} ${y}`;
    }

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function escapeJs(str) {
        return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }
})();
