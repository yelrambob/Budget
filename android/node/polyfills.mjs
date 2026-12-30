// The Node build for Android has no Intl (no ICU data). Budget only formats US dollars and a few
// English dates, so fill in just those. Does nothing where Intl exists.
if (typeof Intl === 'undefined') {
	const MONTHS = 'January February March April May June July August September October November December'.split(' ');
	const DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
	const named = (names, i, style) => (style === 'short' ? names[i].slice(0, 3) : names[i]);

	class NumberFormat {
		format(n) {
			const [whole, cents] = Math.abs(n).toFixed(2).split('.');
			const sign = n < 0 || Object.is(n, -0) ? '-' : '';
			return `${sign}$${whole.replace(/\B(?=(\d{3})+$)/g, ',')}.${cents}`;
		}
	}
	globalThis.Intl = { NumberFormat };

	Date.prototype.toLocaleDateString = function (_locale, o = {}) {
		if (!o.month && !o.weekday && !o.day && !o.year) {
			return `${this.getMonth() + 1}/${this.getDate()}/${this.getFullYear()}`;
		}
		const month = o.month && named(MONTHS, this.getMonth(), o.month);
		const monthDay = [month, o.day && this.getDate()].filter(Boolean).join(' ');
		const parts = [o.weekday && named(DAYS, this.getDay(), o.weekday), monthDay].filter(Boolean);
		if (!o.year) return parts.join(', ');
		// "Mar 5, 2026" but "March 2026"
		return parts.join(', ') + (o.day ? ', ' : ' ') + this.getFullYear();
	};

	Date.prototype.toLocaleTimeString = function (_locale, o = {}) {
		const h = this.getHours();
		const minutes = o.hour && !o.minute ? '' : `:${String(this.getMinutes()).padStart(2, '0')}`;
		return `${h % 12 || 12}${minutes} ${h < 12 ? 'AM' : 'PM'}`;
	};

	Date.prototype.toLocaleString = function (locale, o) {
		return `${this.toLocaleDateString(locale, o)}, ${this.toLocaleTimeString(locale, o)}`;
	};

	// Without ICU, localeCompare is a byte comparison: "apple" would sort after "Zoo".
	const plain = String.prototype.localeCompare;
	String.prototype.localeCompare = function (other) {
		return plain.call(this.toLowerCase(), String(other).toLowerCase()) || plain.call(this, other);
	};
}
