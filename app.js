import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const isStudent = new URLSearchParams(location.search).get("student") === "1";
const settingsRefName = "classroom/current";
let auth, db, currentColors = [];

function showConfigError(message) {
  const target = isStudent ? $("student-color-name") : $("login-error");
  if (target) target.textContent = message;
}
function configIsReady() {
  return firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("PASTE_") && firebaseConfig.projectId && !firebaseConfig.projectId.includes("PASTE_");
}
function validHex(value) { return /^#[0-9a-fA-F]{6}$/.test(value); }
function readableText(hex) {
  const c = hex.replace("#", "");
  const r = parseInt(c.slice(0,2),16), g = parseInt(c.slice(2,4),16), b = parseInt(c.slice(4,6),16);
  return (0.299*r + 0.587*g + 0.114*b) > 150 ? "#172033" : "#ffffff";
}
function chooseColor(colors) {
  const draw = Math.random() * 100;
  let cumulative = 0;
  for (const color of colors) {
    cumulative += Number(color.percent);
    if (draw < cumulative) return color;
  }
  return colors[colors.length - 1]; // protects against tiny floating-point rounding differences
}
async function loadStudent() {
  $("student-view").hidden = false;
  const snapshot = await getDoc(doc(db, "classroom", "current"));
  if (!snapshot.exists()) throw new Error("The teacher has not published color settings yet.");
  const colors = snapshot.data().colors || [];
  if (!colors.length || Math.abs(colors.reduce((s,c)=>s+Number(c.percent),0)-100) > 0.01) throw new Error("Color settings are not ready. Please ask your teacher.");
  const selected = chooseColor(colors);
  $("student-color").style.backgroundColor = selected.hex;
  $("student-color").style.color = readableText(selected.hex);
  $("student-color-name").textContent = selected.name;
}
function addColorRow(color = {name:"New color", hex:"#3b82f6", percent:0}) {
  const row = document.createElement("div");
  row.className = "color-row";
  const name = document.createElement("input"); name.className = "name-input"; name.value = color.name; name.maxLength = 40; name.setAttribute("aria-label","Color name");
  const picker = document.createElement("input"); picker.type = "color"; picker.value = validHex(color.hex) ? color.hex : "#3b82f6"; picker.setAttribute("aria-label","Choose color");
  const wrap = document.createElement("div"); wrap.className = "percent-wrap";
  const percent = document.createElement("input"); percent.className = "percent-input"; percent.type = "number"; percent.min = "0"; percent.max = "100"; percent.step = "0.01"; percent.value = Number(color.percent); percent.setAttribute("aria-label","Probability percentage");
  const suffix = document.createElement("span"); suffix.textContent = "%"; wrap.append(percent,suffix);
  const remove = document.createElement("button"); remove.className = "remove-button"; remove.type = "button"; remove.textContent = "×"; remove.title = "Remove color"; remove.setAttribute("aria-label","Remove color");
  remove.addEventListener("click",()=>{row.remove(); updateTotal();});
  [name,percent].forEach(el=>el.addEventListener("input",updateTotal));
  row.append(name,picker,wrap,remove); $("color-rows").append(row); updateTotal();
}
function readRows() {
  return [...document.querySelectorAll(".color-row")].map(row=>({
    name: row.querySelector(".name-input").value.trim(),
    hex: row.querySelector('input[type="color"]').value,
    percent: Number(row.querySelector(".percent-input").value)
  }));
}
function updateTotal() {
  const rows = readRows();
  const total = rows.reduce((sum,c)=>sum+(Number.isFinite(c.percent)?c.percent:0),0);
  const pill = $("total-pill"); pill.textContent = `Total: ${total.toFixed(2).replace(/\.00$/,'')}%`;
  pill.classList.toggle("valid", rows.length>0 && Math.abs(total-100)<0.005 && rows.every(c=>c.name && c.percent>=0 && c.percent<=100));
  pill.classList.toggle("invalid", !pill.classList.contains("valid"));
}
function renderQR() {
  const link = new URL(location.pathname, location.origin); link.search = "?student=1";
  $("student-link").href = link.href; $("student-link").textContent = link.href;
  const qr = $("qrcode"); qr.innerHTML = "";
  if (window.QRCode) new QRCode(qr,{text:link.href,width:170,height:170,colorDark:"#111827",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.H});
  else qr.textContent = "QR library did not load. You can still share the student link.";
}
async function loadDashboard() {
  $("login-panel").hidden = true; $("dashboard").hidden = false; $("sign-out").hidden = false;
  const snap = await getDoc(doc(db,"classroom","current"));
  currentColors = snap.exists() ? (snap.data().colors || []) : [
    {name:"Green",hex:"#16a34a",percent:99}, {name:"Red",hex:"#dc2626",percent:1}
  ];
  $("color-rows").innerHTML = ""; currentColors.forEach(addColorRow); renderQR();
}
async function publishSettings() {
  const colors = readRows();
  const total = colors.reduce((s,c)=>s+c.percent,0);
  const status = $("save-status"); status.className = "status";
  if (!colors.length) { status.textContent = "Add at least one color."; status.classList.add("error"); return; }
  if (colors.some(c=>!c.name || !validHex(c.hex) || !Number.isFinite(c.percent) || c.percent<0 || c.percent>100)) { status.textContent = "Check each color name and percentage. Values must be between 0 and 100."; status.classList.add("error"); return; }
  if (Math.abs(total-100)>0.005) { status.textContent = `Percentages currently total ${total.toFixed(2)}%. They must total 100%.`; status.classList.add("error"); return; }
  $("save-settings").disabled = true; status.textContent = "Publishing…";
  try {
    await setDoc(doc(db,"classroom","current"),{colors,updatedAt:new Date().toISOString()});
    status.textContent = "Published! New scans will use these probabilities.";
  } catch (error) { status.textContent = error.message; status.classList.add("error"); }
  finally { $("save-settings").disabled = false; }
}

if (!configIsReady()) {
  if (isStudent) { $("student-view").hidden = false; showConfigError("Website setup is not finished yet. Please ask your teacher."); }
  else { $("admin-view").hidden = false; showConfigError("Add your Firebase web app settings to firebase-config.js, then reload this page."); }
} else {
  try {
    const app = initializeApp(firebaseConfig); auth = getAuth(app); db = getFirestore(app);
    if (isStudent) {
      $("student-view").hidden = false;
      loadStudent().catch(err=>showConfigError(err.message || "Unable to load the color assignment."));
    } else {
      $("admin-view").hidden = false;
      $("login-form").addEventListener("submit",async e=>{
        e.preventDefault(); $("login-error").textContent = "";
        try { await signInWithEmailAndPassword(auth,$("email").value,$("password").value); }
        catch(err) { $("login-error").textContent = "Sign-in failed. Check your email and password."; }
      });
      onAuthStateChanged(auth,user=>{
        if (user) loadDashboard().catch(err=>{$("login-error").textContent=err.message;});
        else { $("dashboard").hidden=true; $("login-panel").hidden=false; $("sign-out").hidden=true; }
      });
      $("sign-out").addEventListener("click",()=>signOut(auth));
      $("add-color").addEventListener("click",()=>addColorRow());
      $("save-settings").addEventListener("click",publishSettings);
      $("copy-link").addEventListener("click",async()=>{
        try { await navigator.clipboard.writeText($("student-link").href); $("copy-link").textContent="Copied!"; setTimeout(()=>$("copy-link").textContent="Copy student link",1600); }
        catch { $("save-status").textContent="Copy was blocked by your browser. Copy the link above manually."; }
      });
    }
  } catch (error) { showConfigError("Unable to start the app. Check your Firebase configuration and hosting setup."); }
}
