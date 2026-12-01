/* Boutique Ostiro RP : catalogue Tebex (API Headless), panier local, connexion FiveM puis paiement Tebex. */
(function () {
  "use strict";
  var cfg = window.OSTIRO_SHOP || {};
  var API = "https://headless.tebex.io/api";
  var token = (cfg.tebexToken || "").trim();
  var demo = !token;
  var KEY = "ostiro-shop-cart";
  var PENDING = "ostiro-shop-pending";

  /* ---------- Catalogue d'exemple (affiché seulement sans clé Tebex) ---------- */
  var DEMO = [
    { id: 1, name: "VIP", description: "Des avantages de confort pendant 30 jours.", packages: [
      { id: 101, name: "VIP Bronze", description: "Priorité de file légère, rôle Discord et couleur de pseudo.", total_price: 4.99, image: "assets/img/discord.webp" },
      { id: 102, name: "VIP Argent", description: "Tout le Bronze, plus une plaque d'immatriculation personnalisée.", total_price: 9.99, image: "assets/img/premium-deluxe.webp", featured: true },
      { id: 103, name: "VIP Or", description: "Tout l'Argent, plus un numéro de téléphone au choix.", total_price: 14.99, image: "assets/img/hero-vice-city-nuit.webp" }
    ]},
    { id: 2, name: "Priorité", description: "Passe devant dans la file d'attente quand le serveur est plein.", packages: [
      { id: 201, name: "File prioritaire 30 jours", description: "Tu entres avant les joueurs sans priorité.", total_price: 3.99, image: "assets/img/vice-city-club.webp" }
    ]},
    { id: 3, name: "Cosmétiques", description: "Personnalise ton personnage, sans effet sur l'économie.", packages: [
      { id: 301, name: "Plaque personnalisée", description: "Le texte de ton choix sur un de tes véhicules.", total_price: 2.99, image: "assets/img/leonida-transport.webp" },
      { id: 302, name: "Numéro de téléphone", description: "Un numéro facile à retenir pour ton personnage.", total_price: 2.99, image: "assets/img/contact.webp" }
    ]},
    { id: 4, name: "Soutien", description: "Aide à payer le serveur, sans contrepartie en jeu.", packages: [
      { id: 401, name: "Soutien au serveur", description: "Un rôle Discord de remerciement.", total_price: 5.00, image: "assets/img/communaute.webp" }
    ]}
  ];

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
  var products = {};
  function render(cats) {
    var nav = $("[data-cats]"), box = $("[data-catalog]");
    cats = cats.filter(function (c) { return c.packages && c.packages.length; });
    if (!cats.length) { box.innerHTML = '<p class="empty">Aucune offre pour le moment. Reviens bientôt.</p>'; nav.hidden = true; return; }
    nav.innerHTML = cats.map(function (c, i) { return '<a href="#cat-' + c.id + '"' + (i === 0 ? ' class="is-on"' : "") + ">" + esc(c.name) + "</a>"; }).join("");
    box.innerHTML = cats.map(function (c) {
      var desc = text(c.description);
      return '<section class="cat" id="cat-' + c.id + '" aria-labelledby="cat-t-' + c.id + '"><div class="cat-head"><h2 id="cat-t-' + c.id + '">' + esc(c.name) + "</h2>" + (desc ? "<p>" + esc(desc) + "</p>" : "") + '</div><div class="products">' +
        c.packages.map(function (p) {
          var price = p.total_price != null ? p.total_price : p.base_price;
          products[p.id] = { id: p.id, name: p.name, price: Number(price) || 0, image: p.image || "assets/img/boutique.webp" };
          if (p.currency) currency = p.currency;
          return '<article class="product' + (p.featured ? " is-featured" : "") + '">' +
            '<figure><img src="' + esc(products[p.id].image) + '" alt="" loading="lazy" decoding="async"></figure>' +
            '<div class="body">' + (p.featured ? '<span class="badge">Le plus pris</span>' : "") +
            "<h3>" + esc(p.name) + "</h3><p>" + esc(text(p.description)) + "</p>" +
            '<div class="buy"><span class="price">' + fmt(products[p.id].price) + "</span>" +
            '<button class="btn btn-gold" type="button" data-add="' + p.id + '">Ajouter</button></div></div></article>';
        }).join("") + "</div></section>";
    }).join("");
    spy();
  }
  function spy() {
    var links = $$("[data-cats] a");
    if (!("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) links.forEach(function (a) { a.classList.toggle("is-on", a.getAttribute("href") === "#" + e.target.id); }); });
    }, { rootMargin: "-40% 0px -55% 0px" });
    $$(".cat").forEach(function (s) { io.observe(s); });
  }
  function load() {
    if (demo) { $("[data-demo-note]").hidden = false; render(DEMO); return Promise.resolve(); }
    return api("/accounts/" + encodeURIComponent(token) + "/categories?includePackages=1")
      .then(function (j) { render(j.data || []); })
      .catch(function () { $("[data-catalog]").innerHTML = '<p class="empty">La boutique ne répond pas. Réessaie dans un instant ou ouvre un ticket sur le Discord.</p>'; });
  }

  /* ---------- Panier ---------- */
  var cart = store.get(KEY, []);
  function save() { store.set(KEY, cart); draw(); }
  function add(id) {
    var p = products[id]; if (!p) return;
    var l = cart.find(function (x) { return x.id === p.id; });
    if (l) l.qty += 1; else cart.push({ id: p.id, name: p.name, price: p.price, image: p.image, qty: 1 });
    save(); toast(p.name + " ajouté au panier");
  }
  function setQty(id, d) {
    cart = cart.map(function (l) { if (l.id === id) l.qty += d; return l; }).filter(function (l) { return l.qty > 0; });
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
      return '<div class="line"><img src="' + esc(l.image) + '" alt=""><div><strong>' + esc(l.name) + '</strong><span class="muted">' + fmt(l.price) + "</span>" +
        '<div class="qty"><button type="button" data-qty="-1" data-id="' + l.id + '" aria-label="Retirer un ' + esc(l.name) + '">−</button><span>' + l.qty + '</span><button type="button" data-qty="1" data-id="' + l.id + '" aria-label="Ajouter un ' + esc(l.name) + '">+</button></div></div>' +
        '<span class="amount">' + fmt(l.qty * l.price) + "</span></div>";
    }).join("");
  }
  function open() { document.body.classList.add("cart-open"); $("[data-drawer]").setAttribute("aria-hidden", "false"); $("[data-close-cart].icon-btn").focus(); }
  function close() { document.body.classList.remove("cart-open"); $("[data-drawer]").setAttribute("aria-hidden", "true"); }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-add],[data-qty],[data-open-cart],[data-close-cart],[data-checkout]");
    if (!t) return;
    if (t.hasAttribute("data-add")) add(Number(t.getAttribute("data-add")));
    else if (t.hasAttribute("data-qty")) setQty(Number(t.getAttribute("data-id")), Number(t.getAttribute("data-qty")));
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
    if (demo) { fail("Mode exemple : le paiement sera actif quand la clé Tebex sera ajoutée."); return; }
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
      return p.then(function () { return api("/baskets/" + ident + "/packages", { method: "POST", body: JSON.stringify({ package_id: l.id, quantity: l.qty }) }); });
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
