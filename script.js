const STORAGE_KEY = "dawri_queue_state_v1";

// الحالة الافتراضية للمشروع
const defaultState = {
  nextNumber: 1,
  nextUrgentNumber: 1,
  avgMinutes: 10,
  completedCount: 0,
  soundEnabled: true,
  lastUrgentAlert: false,
  currentServing: null,
  queue: [],
  trackedTicketNumber: null,
};

let state = loadState();
let toastTimer = null;

// عناصر الصفحة
const tabPatient = document.getElementById("tabPatient");
const tabReception = document.getElementById("tabReception");
const patientView = document.getElementById("patientView");
const receptionView = document.getElementById("receptionView");
const urgentBanner = document.getElementById("urgentBanner");

// عناصر واجهة المريض
const currentTurnDisplay = document.getElementById("currentTurnDisplay");
const currentTurnName = document.getElementById("currentTurnName");
const patientTotalWaiting = document.getElementById("patientTotalWaiting");
const patientAvgDisplay = document.getElementById("patientAvgDisplay");
const bookingForm = document.getElementById("bookingForm");
const patientNameInput = document.getElementById("patientNameInput");
const ticketLookupInput = document.getElementById("ticketLookupInput");
const lookupBtn = document.getElementById("lookupBtn");
const trackedTicketCard = document.getElementById("trackedTicketCard");
const trackedNumber = document.getElementById("trackedNumber");
const trackedName = document.getElementById("trackedName");
const trackedStatus = document.getElementById("trackedStatus");
const trackedAhead = document.getElementById("trackedAhead");
const trackedEta = document.getElementById("trackedEta");
const patientWaitingList = document.getElementById("patientWaitingList");

// عناصر لوحة الاستقبال
const statServing = document.getElementById("statServing");
const statWaiting = document.getElementById("statWaiting");
const statUrgent = document.getElementById("statUrgent");
const statCompleted = document.getElementById("statCompleted");
const receptionCurrentText = document.getElementById("receptionCurrentText");
const callNextBtn = document.getElementById("callNextBtn");
const soundToggleBtn = document.getElementById("soundToggleBtn");
const avgMinutesInput = document.getElementById("avgMinutesInput");
const urgentForm = document.getElementById("urgentForm");
const urgentNameInput = document.getElementById("urgentNameInput");
const receptionQueueList = document.getElementById("receptionQueueList");
const resetQueueBtn = document.getElementById("resetQueueBtn");
const toastEl = document.getElementById("toast");

// تحميل وحفظ البيانات في المتصفح
function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return { ...defaultState };
    return { ...defaultState, ...JSON.parse(saved) };
  } catch {
    return { ...defaultState };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// عرض إشعار سريع
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 2800);
}

// تشغيل نغمة تنبيه بسيطة عند استدعاء الدور التالي
function playChime() {
  if (!state.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // تجاهل الخطأ إذا منع المتصفح التشغيل التلقائي
  }
}

// تنسيق الوقت المتوقع
function formatEta(minutes) {
  if (minutes <= 0) return "الآن";
  if (minutes < 60) return `${minutes} دقيقة`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours} ساعة` : `${hours} س و ${rem} د`;
}

// حساب الوقت المتوقع لموقع معين في قائمة الانتظار
function calculateEta(indexInQueue) {
  const servingOffset = state.currentServing ? 1 : 0;
  return (indexInQueue + servingOffset) * state.avgMinutes;
}

// حماية النصوص عند عرضها
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return map[ch];
  });
}

// التبديل بين واجهة المريض ولوحة الاستقبال
function switchTab(target) {
  const isPatient = target === "patient";
  tabPatient.classList.toggle("active", isPatient);
  tabReception.classList.toggle("active", !isPatient);
  patientView.classList.toggle("active", isPatient);
  receptionView.classList.toggle("active", !isPatient);
}

tabPatient.addEventListener("click", () => switchTab("patient"));
tabReception.addEventListener("click", () => switchTab("reception"));

// حجز دور جديد (مريض عادي)
bookingForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = patientNameInput.value.trim();
  if (!name) return;

  const ticket = {
    number: String(state.nextNumber++),
    name,
    urgent: false,
    createdAt: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
  };

  state.queue.push(ticket);
  state.trackedTicketNumber = ticket.number;
  patientNameInput.value = "";
  saveState();
  render();
  showToast(`تم حجز دورك بنجاح! رقم تذكرتك هو ${ticket.number}`);
});

// البحث عن تذكرة
function lookupTicket() {
  const query = ticketLookupInput.value.trim().toUpperCase();
  if (!query) {
    showToast("أدخل رقم التذكرة أولاً");
    return;
  }

  const foundInServing =
    state.currentServing && state.currentServing.number.toUpperCase() === query;
  const foundInQueue = state.queue.some((t) => t.number.toUpperCase() === query);

  if (!foundInServing && !foundInQueue) {
    showToast(`لم يتم العثور على تذكرة برقم ${query} في الدور الحالي`);
    return;
  }

  state.trackedTicketNumber = query;
  saveState();
  render();
}

lookupBtn.addEventListener("click", lookupTicket);
ticketLookupInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    lookupTicket();
  }
});

// إضافة حالة طارئة (توضع في بداية قائمة الانتظار)
urgentForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = urgentNameInput.value.trim();
  if (!name) return;

  const ticket = {
    number: `U${state.nextUrgentNumber++}`,
    name,
    urgent: true,
    createdAt: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
  };

  state.queue.unshift(ticket);
  state.lastUrgentAlert = true;
  urgentNameInput.value = "";
  saveState();
  render();
  showToast(`تمت إضافة الحالة الطارئة ${ticket.number} في بداية الدور`);
});

// استدعاء الدور التالي
callNextBtn.addEventListener("click", () => {
  if (state.currentServing) {
    state.completedCount += 1;
  }

  if (state.queue.length === 0) {
    state.currentServing = null;
    state.lastUrgentAlert = false;
    saveState();
    render();
    showToast("لا يوجد مرضى في قائمة الانتظار حالياً");
    return;
  }

  state.currentServing = state.queue.shift();
  state.lastUrgentAlert = false;
  playChime();
  saveState();
  render();
  showToast(`الدور الآن للرقم ${state.currentServing.number} (${state.currentServing.name})`);
});

// تأجيل دور (يتأخر مركزين في القائمة)
function postponeTicket(index) {
  if (index >= state.queue.length - 1) {
    showToast("هذا الدور هو الأخير بالفعل في القائمة");
    return;
  }
  const newIndex = Math.min(index + 2, state.queue.length - 1);
  const [ticket] = state.queue.splice(index, 1);
  state.queue.splice(newIndex, 0, ticket);
  saveState();
  render();
  showToast(`تم تأجيل الدور ${ticket.number}`);
}

// إلغاء دور
function cancelTicket(index) {
  const [ticket] = state.queue.splice(index, 1);
  if (
    state.trackedTicketNumber &&
    state.trackedTicketNumber.toUpperCase() === ticket.number.toUpperCase()
  ) {
    state.trackedTicketNumber = null;
  }
  saveState();
  render();
  showToast(`تم إلغاء الدور ${ticket.number}`);
}

// تغيير متوسط وقت الدور
avgMinutesInput.addEventListener("change", () => {
  const val = Math.max(1, Math.min(120, Number(avgMinutesInput.value) || 10));
  state.avgMinutes = val;
  avgMinutesInput.value = val;
  saveState();
  render();
});

// تفعيل / كتم الصوت
soundToggleBtn.addEventListener("click", () => {
  state.soundEnabled = !state.soundEnabled;
  saveState();
  render();
});

// إعادة ضبط القائمة بالكامل
resetQueueBtn.addEventListener("click", () => {
  const ok = confirm("هل أنت متأكد من مسح قائمة الانتظار وإعادة ضبط الأرقام؟");
  if (!ok) return;
  state = { ...defaultState, soundEnabled: state.soundEnabled, avgMinutes: state.avgMinutes };
  saveState();
  render();
  showToast("تمت إعادة ضبط القائمة");
});

// رسم وتحديث واجهة المريض
function renderTrackedTicket() {
  if (!state.trackedTicketNumber) {
    trackedTicketCard.classList.add("hidden");
    return;
  }

  const target = state.trackedTicketNumber.toUpperCase();
  trackedTicketCard.classList.remove("is-serving", "is-urgent");

  if (state.currentServing && state.currentServing.number.toUpperCase() === target) {
    trackedTicketCard.classList.remove("hidden");
    trackedTicketCard.classList.add("is-serving");
    trackedNumber.textContent = state.currentServing.number;
    trackedName.textContent = state.currentServing.name;
    trackedStatus.textContent = "دورك الآن!";
    trackedStatus.className = "badge serving";
    trackedAhead.textContent = "0";
    trackedEta.textContent = "تفضل بالدخول";
    return;
  }

  const idx = state.queue.findIndex((t) => t.number.toUpperCase() === target);
  if (idx === -1) {
    trackedTicketCard.classList.add("hidden");
    return;
  }

  const ticket = state.queue[idx];
  trackedTicketCard.classList.remove("hidden");
  if (ticket.urgent) trackedTicketCard.classList.add("is-urgent");

  trackedNumber.textContent = ticket.number;
  trackedName.textContent = ticket.name;
  trackedStatus.textContent = ticket.urgent ? "حالة طارئة" : "في الانتظار";
  trackedStatus.className = ticket.urgent ? "badge urgent" : "badge";
  trackedAhead.textContent = String(idx);
  trackedEta.textContent = formatEta(calculateEta(idx));
}

// رسم وتحديث كل العناصر
function render() {
  // تنبيه الحالة الطارئة
  urgentBanner.classList.toggle("hidden", !state.lastUrgentAlert);

  // الدور الحالي
  if (state.currentServing) {
    currentTurnDisplay.textContent = state.currentServing.number;
    currentTurnName.textContent = `${state.currentServing.name}${
      state.currentServing.urgent ? " (حالة طارئة)" : ""
    }`;
    statServing.textContent = state.currentServing.number;
    receptionCurrentText.textContent = `${state.currentServing.number} — ${state.currentServing.name}`;
  } else {
    currentTurnDisplay.textContent = "—";
    currentTurnName.textContent = "لا يوجد دور قيد الخدمة حالياً";
    statServing.textContent = "—";
    receptionCurrentText.textContent = "لا يوجد أحد حالياً";
  }

  // الإحصائيات
  const urgentCount = state.queue.filter((t) => t.urgent).length;
  patientTotalWaiting.textContent = String(state.queue.length);
  patientAvgDisplay.textContent = String(state.avgMinutes);
  statWaiting.textContent = String(state.queue.length);
  statUrgent.textContent = String(urgentCount);
  statCompleted.textContent = String(state.completedCount);
  avgMinutesInput.value = state.avgMinutes;
  soundToggleBtn.textContent = state.soundEnabled ? "الصوت: مفعّل" : "الصوت: مكتوم";

  // التذكرة المتتبَّعة
  renderTrackedTicket();

  // قائمة الانتظار في واجهة المريض
  if (state.queue.length === 0) {
    patientWaitingList.innerHTML = `<li class="empty-state">لا يوجد منتظرون حالياً — يمكنك حجز أول دور!</li>`;
  } else {
    patientWaitingList.innerHTML = state.queue
      .map((ticket, index) => {
        const isTracked =
          state.trackedTicketNumber &&
          ticket.number.toUpperCase() === state.trackedTicketNumber.toUpperCase();
        const classes = ["queue-item"];
        if (ticket.urgent) classes.push("urgent");
        if (isTracked) classes.push("tracked");

        return `
          <li class="${classes.join(" ")}">
            <div class="queue-info">
              <div class="queue-num">${escapeHtml(ticket.number)}</div>
              <div>
                <strong>${escapeHtml(ticket.name)}</strong>
                <div class="queue-meta">
                  المنتظرون قبله: ${index} • المتوقع: ${formatEta(calculateEta(index))}
                </div>
              </div>
            </div>
            ${
              ticket.urgent
                ? `<span class="badge urgent">حالة طارئة</span>`
                : isTracked
                ? `<span class="badge">تذكرتك</span>`
                : ""
            }
          </li>
        `;
      })
      .join("");
  }

  // قائمة الانتظار في لوحة الاستقبال
  if (state.queue.length === 0) {
    receptionQueueList.innerHTML = `<li class="empty-state">قائمة الانتظار فارغة حالياً.</li>`;
  } else {
    receptionQueueList.innerHTML = state.queue
      .map(
        (ticket, index) => `
          <li class="queue-item ${ticket.urgent ? "urgent" : ""}">
            <div class="queue-info">
              <div class="queue-num">${escapeHtml(ticket.number)}</div>
              <div>
                <strong>${escapeHtml(ticket.name)}</strong>
                ${ticket.urgent ? `<span class="badge urgent">طارئة</span>` : ""}
                <div class="queue-meta">
                  وقت التسجيل: ${escapeHtml(ticket.createdAt)} • المتوقع: ${formatEta(
          calculateEta(index)
        )}
                </div>
              </div>
            </div>
            <div class="queue-actions">
              <button
                type="button"
                class="btn btn-warning btn-sm"
                onclick="postponeTicket(${index})"
              >
                تأجيل
              </button>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                onclick="cancelTicket(${index})"
              >
                إلغاء
              </button>
            </div>
          </li>
        `
      )
      .join("");
  }
}

// إتاحة الدوال لأزرار التأجيل والإلغاء
window.postponeTicket = postponeTicket;
window.cancelTicket = cancelTicket;

// التشغيل الأولي
render();