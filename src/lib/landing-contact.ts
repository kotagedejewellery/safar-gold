// Store details shown on the public landing page. Fill these in with data confirmed by Safar.
// The "Kunjungi toko" section and its links stay hidden until an address is set, so no placeholder is ever published.
export type LandingContact = {
	/** Full street address, one line per entry. */
	address: string[];
	/** Google Maps share link for the store. */
	mapsUrl: string | null;
	/** Google Maps embed URL for the map on the page (loaded lazily); null hides the map. */
	mapsEmbedUrl: string | null;
	/** WhatsApp number in international format without "+" or spaces, e.g. "6281234567890". */
	whatsapp: string | null;
	/** Phone number as it should be displayed. */
	phone: string | null;
	/** The same number in international format for search engines, e.g. '+62-852-8100-8200'. */
	schemaTelephone: string | null;
	/** Opening hours, e.g. { days: 'Senin–Sabtu', time: '09.00–17.00 WIB', weekdays: [1, 2, 3, 4, 5, 6] }; leave days empty to show the time only.
	 * weekdays lists the days the row covers (0 = Minggu … 6 = Sabtu, in WIB) so the page can mark today's row. */
	hours: { days: string; time: string; weekdays: number[] }[];
	/** The same hours for search engines (schema.org openingHours), e.g. 'Mo-Sa 09:00-17:00'. */
	schemaHours: string[];
	/** The same address split into schema.org PostalAddress fields for search engines. */
	schemaAddress: { streetAddress: string; addressLocality: string; addressRegion: string; postalCode: string } | null;
	/** Instagram handle without "@". */
	instagram: string | null;
};

// Source: Safar Gold Google Business profile and Instagram @safargold.id, supplied by the user on 8 December 2026;
// WhatsApp number and opening days confirmed by the user the same day.
export const landingContact: LandingContact = {
	address: ['Jl. Gedongkuning Selatan No. 97, Pringgolayan', 'Banguntapan, Kabupaten Bantul', 'Daerah Istimewa Yogyakarta 55194'],
	mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Safar+Gold+Jl.+Gedongkuning+Selatan+No.+97+Banguntapan+Bantul',
	mapsEmbedUrl: 'https://www.google.com/maps?q=Safar+Gold+Jl.+Gedongkuning+Selatan+No.+97+Banguntapan+Bantul&output=embed',
	whatsapp: '6285281008200',
	phone: '0852-8100-8200',
	schemaTelephone: '+62-852-8100-8200',
	hours: [{ days: 'Senin–Sabtu', time: '09.00–17.00 WIB', weekdays: [1, 2, 3, 4, 5, 6] }, { days: 'Minggu', time: 'Tutup', weekdays: [0] }],
	schemaHours: ['Mo-Sa 09:00-17:00'],
	schemaAddress: { streetAddress: 'Jl. Gedongkuning Selatan No. 97, Pringgolayan', addressLocality: 'Banguntapan, Kabupaten Bantul', addressRegion: 'Daerah Istimewa Yogyakarta', postalCode: '55194' },
	instagram: 'safargold.id'
};
