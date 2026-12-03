(function () {
  const here = location.pathname.replace(/\\/g, "/");
  const onMap = /\/pages\/map\.html$/.test(here);
  const onFlow = /\/flow(\/|$)/.test(here);
  document.querySelectorAll("nav a").forEach((a) => {
    const href = a.getAttribute("href") || "";
    const file = href.split("/").pop();
    const active = (onMap && file === "map.html") || (onFlow && href.indexOf("flow") !== -1);
    if (active) a.classList.add("active");
  });
})();
