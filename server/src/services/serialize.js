// DB rows -> the exact shape the React UI already consumes.
export function loadProperties(db, { ids, statuses = ['active'], hostId } = {}) {
  const where = [`p.status IN (${statuses.map(() => '?').join(',')})`];
  const params = [...statuses];
  if (ids) { where.push(`p.id IN (${ids.map(() => '?').join(',')})`); params.push(...ids); }
  if (hostId) { where.push('p.host_id = ?'); params.push(hostId); }

  const rows = db.prepare(`
    SELECT p.*, h.name AS h_name, h.avatar AS h_avatar, h.is_superhost AS h_super, h.years_hosting AS h_years,
           h.response_time AS h_resp, h.phone AS h_phone, h.bio AS h_bio
    FROM properties p JOIN hosts h ON h.id = p.host_id
    WHERE ${where.join(' AND ')}
    ORDER BY p.is_guest_favorite DESC, p.created_at DESC`).all(...params);
  if (!rows.length) return [];

  const idList = rows.map((r) => r.id);
  const marks = idList.map(() => '?').join(',');
  const group = (sql, key = 'property_id') => {
    const out = {};
    for (const r of db.prepare(sql).all(...idList)) (out[r[key]] ||= []).push(r);
    return out;
  };
  const images = group(`SELECT * FROM property_images WHERE property_id IN (${marks}) ORDER BY position, id`);
  const amenities = group(`SELECT * FROM amenities WHERE property_id IN (${marks}) ORDER BY id`);
  const reviews = group(`SELECT * FROM reviews WHERE property_id IN (${marks}) ORDER BY id DESC`);

  return rows.map((r) => {
    const rv = reviews[r.id] || [];
    const live = rv.filter((x) => x.booking_ref); // verified-stay reviews only count towards the blend
    const count = r.base_reviews_count + live.length;
    const rating = count === 0 ? null
      : Math.round(((r.base_rating * r.base_reviews_count + live.reduce((s, x) => s + x.rating, 0)) / count) * 100) / 100;
    return {
      id: r.id,
      status: r.status,
      title: r.title,
      subtitle: r.subtitle,
      zone: r.zone,
      exactLocation: r.exact_location,
      distanceInfo: r.distance_info,
      category: r.category,
      tags: JSON.parse(r.tags),
      priceKES: r.price_kes,
      comparePlatformPriceKES: r.compare_price_kes,
      rating,
      reviewsCount: count,
      isGuestFavorite: !!r.is_guest_favorite,
      isDirectHost: !!r.is_direct_host,
      bestValue: !!r.best_value,
      priceDrop: !!r.price_drop,
      maxGuests: r.max_guests,
      minNights: r.min_nights,
      bedrooms: r.bedrooms,
      beds: r.beds,
      baths: r.baths,
      coords: { lat: r.lat, lng: r.lng },
      host: {
        name: r.h_name, avatar: r.h_avatar, isSuperhost: !!r.h_super, yearsHosting: r.h_years,
        responseTime: r.h_resp, phone: r.h_phone, bio: r.h_bio
      },
      images: (images[r.id] || []).map((i) => i.url),
      description: r.description,
      amenities: (amenities[r.id] || []).map((a) => ({ name: a.name, icon: a.icon, category: a.category })),
      reviews: rv.map((x) => ({
        author: x.author, location: x.location, date: x.display_date, rating: x.rating, text: x.text,
        verified: !!x.booking_ref
      }))
    };
  });
}
