/**
 * สคริปต์เล็ก ๆ ใน <head> ที่จับ beforeinstallprompt ตั้งแต่ก่อน React hydrate
 * (เหตุการณ์นี้ยิงครั้งเดียว ถ้ารอให้คอมโพเนนต์ mount อาจพลาด) แล้วเก็บไว้ที่ window.__spInstallPrompt
 */
export const PWA_INIT_SCRIPT = `(function(){window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__spInstallPrompt=e;window.dispatchEvent(new Event("sp-install-change"))});window.addEventListener("appinstalled",function(){window.__spInstallPrompt=null;window.__spInstalled=true;window.dispatchEvent(new Event("sp-install-change"))})})();`;
