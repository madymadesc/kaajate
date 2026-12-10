// Bibliothèques externes : depuis Internet sur le site, depuis l'application (hors-ligne) dans l'APK
const local = window.KAAJATE_VENDOR || {};
export const VENDOR = {
    zxing: local.zxing || "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js",
    html2canvas: local.html2canvas || "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js",
    html2pdf: local.html2pdf || "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"
};
