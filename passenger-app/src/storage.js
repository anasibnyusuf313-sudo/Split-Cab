// Keeps each app's saved data separate when all apps share one website.
const app = (window.location.pathname.split('/')[1] || 'home') + ':';
const get = Storage.prototype.getItem;
const set = Storage.prototype.setItem;
const del = Storage.prototype.removeItem;
Storage.prototype.getItem = function (k) { return get.call(this, app + k); };
Storage.prototype.setItem = function (k, v) { return set.call(this, app + k, v); };
Storage.prototype.removeItem = function (k) { return del.call(this, app + k); };
