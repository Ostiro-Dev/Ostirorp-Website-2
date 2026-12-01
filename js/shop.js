/* Boutique Ostiro RP : catalogue Tebex (API Headless), panier local, connexion FiveM puis paiement Tebex. */
(function () {
  "use strict";
  var cfg = window.OSTIRO_SHOP || {};
  var API = "https://headless.tebex.io/api";
  var token = (cfg.tebexToken || "").trim();
  var demo = !token;
  var KEY = "ostiro-shop-cart";
  var PENDING = "ostiro-shop-pending";

  /* ---------- Outils ---------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var currency = cfg.currency || "EUR";
  var fmt = function (n) { return new Intl.NumberFormat("fr-FR", { style: "currency", currency: currency }).format(n || 0); };
  var text = function (html) { var d = new DOMParser().parseFromString(html || "", "text/html"); return (d.body.textContent || "").trim(); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var toastEl = $("[data-toast]"), toastT;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("is-on"); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2200); }
  function api(path, opts) {
    return fetch(API + path, Object.assign({ headers: { "Content-Type": "application/json", "Accept": "application/json" } }, opts || {}))
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.detail || j.title || ("Erreur " + r.status)); return j; }); });
  }

  /* Liens vers le site principal */
  if (cfg.siteUrl) $$("[data-site]").forEach(function (a) { a.href = cfg.siteUrl.replace(/\/?$/, "/") + a.getAttribute("data-site"); });

  /* ---------- Catalogue ---------- */
  var CAT = window.OSTIRO_CATALOG || { categories: [], grades: [], perks: [] };
  var products = {};
  var cats = [];
  var live = false;
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-label="Inclus"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var norm = function (s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ""); };

  /* Fusionne Tebex (prix, id, image) avec le catalogue local (ordre, images, textes). */
  function merge(tebexCats) {
    var byName = {};
    (tebexCats || []).forEach(function (c) { (c.packages || []).forEach(function (p) { byName[norm(p.name)] = p; if (p.currency) currency = p.currency; }); });
    live = Object.keys(byName).length > 0;
    cats = CAT.categories.map(function (c) {
      return { slug: c.slug, name: c.name, image: c.image, packages: c.packages.map(function (p, i) {
        var t = byName[norm(p.name)];
        var id = t ? t.id : c.slug + "-" + i;
        var item = { id: id, name: p.name, price: t ? Number(t.total_price != null ? t.total_price : t.base_price) : p.price,
          image: (t && t.image) || p.image || c.image, description: p.description, featured: p.featured, subscription: p.subscription, buyable: !!t };
        products[id] = item;
        return item;
      }) };
    });
    $("[data-demo-note]").hidden = live;
  }

  function card(p) {
    return '<article class="product' + (p.featured ? " is-featured" : "") + '">' +
      '<figure><img src="' + esc(p.image) + '" alt="" loading="lazy" decoding="async"></figure>' +
      '<div class="body">' + (p.featured ? '<span class="badge">Le plus pris</span>' : "") +
      "<h3>" + esc(p.name) + "</h3><p>" + esc(p.description || "") + "</p>" +
      '<div class="buy"><span class="price">' + fmt(p.price) + (p.subscription ? "<small>/mois</small>" : "") + "</span>" +
      '<button class="btn btn-gold" type="button" data-add="' + esc(p.id) + '"' + (p.buyable ? "" : " disabled") + ">Ajouter</button></div></div></article>";
  }

  function renderHome() {
    var best = [];
    cats.forEach(function (c) { c.packages.forEach(function (p) { if (p.featured) best.push(p); }); });
    $("[data-best]").innerHTML = best.map(card).join("");
    $("[data-tiles]").innerHTML = cats.map(function (c) {
      return '<a class="cat-tile" href="#' + c.slug + '"><img src="' + esc(c.image) + '" alt="" loading="lazy"><h3>' + esc(c.name) + "</h3><span>" + c.packages.length + " offres</span></a>";
    }).join("");
  }

  function renderCompare() {
    var abo = cats.filter(function (c) { return c.slug === "abonnements"; })[0];
    if (!abo) return;
    var cols = abo.packages;
    var head = '<thead><tr><th scope="col"><span class="visually-hidden" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Avantage</span></th>' + cols.map(function (p) {
      return '<th scope="col"' + (p.featured ? ' class="is-best"' : "") + ">" + (p.featured ? '<span class="best-tag">Le plus pris</span>' : "") +
        '<span class="grade-name">' + esc(p.name.replace(/^Grade\s+/i, "")) + '</span><span class="grade-price">' + fmt(p.price) + " <small>/mois</small></span>" +
        '<button class="btn btn-gold" type="button" data-add="' + esc(p.id) + '"' + (p.buyable ? "" : " disabled") + ">Choisir</button></th>";
    }).join("") + "</tr></thead>";
    var body = "<tbody>" + (CAT.perks || []).map(function (row) {
      return '<tr><th scope="row">' + esc(row[0]) + "</th>" + row[1].map(function (v, i) {
        var cls = cols[i] && cols[i].featured ? ' class="is-best"' : "";
        var cell = v === true ? '<span class="yes">' + CHECK + "</span>" : v === false ? '<span class="no" aria-label="Non inclus">-</span>' : esc(v);
        return "<td" + cls + ">" + cell + "</td>";
      }).join("") + "</tr>";
    }).join("") + "</tbody>";
    $("[data-compare]").innerHTML = head + body;
  }

  function renderList(slug) {
    var c = cats.filter(function (x) { return x.slug === slug; })[0];
    if (!c) return false;
    $("[data-list-title]").textContent = c.name;
    $("[data-list-desc]").textContent = c.packages.length + " offres, livrées sur ton personnage à ta prochaine connexion.";
    $("[data-list]").innerHTML = c.packages.map(card).join("");
    return true;
  }

  function route() {
    var v = (location.hash || "#accueil").slice(1);
    var known = v === "accueil" || v === "abonnements" || cats.some(function (c) { return c.slug === v; });
    if (!known) v = "accueil";
    $$("[data-view]").forEach(function (s) { s.hidden = true; });
    if (v === "accueil" || v === "abonnements") $('[data-view="' + v + '"]').hidden = false;
    else { renderList(v); $('[data-view="list"]').hidden = false; }
    $$("[data-view-link]").forEach(function (a) { if (a.getAttribute("data-view-link") === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    var m = $("details.menu"); if (m) m.open = false;
    window.scrollTo(0, 0);
  }

  function load() {
    var done = function (tc) { merge(tc); cart = cart.filter(function (l) { return products[l.id] && products[l.id].buyable; }); save(); renderHome(); renderCompare(); route(); };
    if (demo) { done([]); return Promise.resolve(); }
    return api("/accounts/" + encodeURIComponent(token) + "/categories?includePackages=1")
      .then(function (j) { done(j.data || []); })
      .catch(function () { done([]); });
  }
  window.addEventListener("hashchange", route);

  /* ---------- Panier ---------- */
  var cart = store.get(KEY, []);
  function save() { store.set(KEY, cart); draw(); }
  function add(id) {
    var p = products[id]; if (!p || !p.buyable) return;
    var l = cart.find(function (x) { return String(x.id) === String(p.id); });
    if (l) { if (!p.subscription) l.qty += 1; } else cart.push({ id: p.id, name: p.name, price: p.price, image: p.image, qty: 1, sub: !!p.subscription });
    save(); toast(p.name + " ajouté au panier");
  }
  function setQty(id, d) {
    cart = cart.map(function (l) { if (String(l.id) === String(id) && !(l.sub && d > 0)) l.qty += d; return l; }).filter(function (l) { return l.qty > 0; });
    save();
  }
  function draw() {
    var n = cart.reduce(function (s, l) { return s + l.qty; }, 0);
    var total = cart.reduce(function (s, l) { return s + l.qty * l.price; }, 0);
    $$("[data-cart-count]").forEach(function (e) { e.textContent = n; });
    $("[data-total]").textContent = fmt(total);
    $("[data-checkout]").disabled = !n;
    $("[data-checkout]").setAttribute("aria-disabled", String(!n));
    var box = $("[data-lines]");
    if (!n) { box.innerHTML = '<div class="cart-empty"><p>Ton panier est vide.</p><button class="btn btn-line" type="button" data-close-cart>Voir les offres</button></div>'; return; }
    box.innerHTML = cart.map(function (l) {
      return '<div class="line"><img src="' + esc(l.image) + '" alt=""><div><strong>' + esc(l.name) + '</strong><span class="muted">' + fmt(l.price) + (l.sub ? " /mois" : "") + "</span>" +
        '<div class="qty"><button type="button" data-qty="-1" data-id="' + l.id + '" aria-label="Retirer un ' + esc(l.name) + '">−</button><span>' + l.qty + '</span><button type="button" data-qty="1" data-id="' + l.id + '" aria-label="Ajouter un ' + esc(l.name) + '">+</button></div></div>' +
        '<span class="amount">' + fmt(l.qty * l.price) + "</span></div>";
    }).join("");
  }
  function open() { document.body.classList.add("cart-open"); $("[data-drawer]").setAttribute("aria-hidden", "false"); $("[data-close-cart].icon-btn").focus(); }
  function close() { document.body.classList.remove("cart-open"); $("[data-drawer]").setAttribute("aria-hidden", "true"); }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-add],[data-qty],[data-open-cart],[data-close-cart],[data-checkout]");
    if (!t) return;
    if (t.hasAttribute("data-add")) add(t.getAttribute("data-add"));
    else if (t.hasAttribute("data-qty")) setQty(t.getAttribute("data-id"), Number(t.getAttribute("data-qty")));
    else if (t.hasAttribute("data-open-cart")) open();
    else if (t.hasAttribute("data-close-cart")) close();
    else if (t.hasAttribute("data-checkout")) checkout();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });

  /* ---------- Paiement : panier Tebex -> connexion FiveM -> ajout des produits -> page de paiement ---------- */
  function fail(msg) {
    var b = $("[data-checkout]"); b.disabled = false; b.textContent = "Payer avec Tebex";
    var el = $("[data-error]"); el.textContent = msg; el.hidden = false;
  }
  function here() { return location.href.split("#")[0].split("?")[0]; }
  function checkout() {
    if (!cart.length) return;
    $("[data-error]").hidden = true;
    if (demo || !live) { fail("Ces produits ne sont pas encore en vente. Réessaie bientôt."); return; }
    var b = $("[data-checkout]"); b.disabled = true; b.textContent = "Préparation du paiement…";
    api("/accounts/" + encodeURIComponent(token) + "/baskets", {
      method: "POST",
      body: JSON.stringify({ complete_url: here() + "?merci=1", cancel_url: here(), complete_auto_redirect: true })
    }).then(function (j) {
      var basket = j.data;
      store.set(PENDING, { ident: basket.ident, checkout: basket.links && basket.links.checkout });
      return api("/accounts/" + encodeURIComponent(token) + "/baskets/" + basket.ident + "/auth?returnUrl=" + encodeURIComponent(here() + "?panier=" + basket.ident));
    }).then(function (auth) {
      var list = Array.isArray(auth) ? auth : (auth.data || []);
      if (!list.length || !list[0].url) throw new Error("Connexion indisponible");
      location.href = list[0].url;
    }).catch(function () { fail("Le paiement n'a pas pu démarrer. Réessaie, ou ouvre un ticket sur le Discord si ça continue."); });
  }
  function resume(ident) {
    var pending = store.get(PENDING, null);
    if (!pending || pending.ident !== ident || !cart.length) return;
    open();
    var b = $("[data-checkout]"); b.disabled = true; b.textContent = "Redirection vers le paiement…";
    cart.reduce(function (p, l) {
      return p.then(function () { return api("/baskets/" + ident + "/packages", { method: "POST", body: JSON.stringify({ package_id: Number(l.id), quantity: l.qty, type: l.sub ? "subscription" : "single" }) }); });
    }, Promise.resolve()).then(function (j) {
      var url = (j && j.data && j.data.links && j.data.links.checkout) || pending.checkout;
      store.del(PENDING);
      location.href = url;
    }).catch(function () { fail("Un produit n'a pas pu être ajouté. Vérifie ton panier et réessaie."); });
  }

  /* ---------- Démarrage ---------- */
  draw();
  load().then(function () {
    var q = new URLSearchParams(location.search);
    if (q.get("panier")) resume(q.get("panier"));
    if (q.get("merci")) { cart = []; save(); history.replaceState(null, "", here()); toast("Merci ! Ton achat arrive en jeu à ta prochaine connexion."); }
  });
})();
