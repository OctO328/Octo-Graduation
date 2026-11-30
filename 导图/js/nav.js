(function () {
  const here = location.pathname.replace(/\\/g, "/");
  document.querySelectorAll("nav a").forEach((a) => {
    const href = a.getAttribute("href") || "";
    if (!href || href === "#") return;
    const norm = href.replace(/^\.\.\//, "/").replace(/^\.\//, "/");
    if (here.endsWith(href.replace("../", "/").replace("./", "/")) || here.endsWith(href)) {
      a.classList.add("active");
    }
    // pages vs root
    const file = href.split("/").pop();
    if (file && here.endsWith("/" + file)) a.classList.add("active");
    if ((here.endsWith("/导图/") || here.endsWith("/导图/index.html") || /index\.html$/.test(here)) && file === "index.html") {
      a.classList.add("active");
    }
  });
})();