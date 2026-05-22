const pool = require('../config/db');

function getDb(dbClient) {
  return dbClient || pool;
}

async function withTransaction(callback) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE news IN EXCLUSIVE MODE');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function createNews(payload, dbClient) {
  const db = getDb(dbClient);
  const query = `
    INSERT INTO news (title, content, img_desktop, img_mobile, youtube_url, external_url, slug, display_order)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING news_id, title, content, img_desktop, img_mobile, youtube_url, external_url, slug, display_order, created_at
  `;

  const values = [
    payload.title,
    payload.content,
    payload.img_desktop,
    payload.img_mobile,
    payload.youtube_url,
    payload.external_url,
    payload.slug,
    payload.display_order,
  ];

  const result = await db.query(query, values);
  return result.rows[0];
}

async function findNewsById(newsId, dbClient) {
  const db = getDb(dbClient);

  const result = await db.query(
    `
      SELECT news_id, title, content, img_desktop, img_mobile, youtube_url, external_url, slug, display_order, created_at
      FROM news
      WHERE news_id = $1
    `,
    [newsId]
  );

  return result.rows[0] || null;
}

async function findNewsBySlug(slug, dbClient) {
  const db = getDb(dbClient);

  const result = await db.query(
    `
      SELECT news_id, title, content, img_desktop, img_mobile, youtube_url, external_url, slug, display_order, created_at
      FROM news
      WHERE slug = $1
    `,
    [slug]
  );

  return result.rows[0] || null;
}

async function existsSlug(slug, excludeNewsId = null, dbClient) {
  const db = getDb(dbClient);

  const result = await db.query(
    `
      SELECT 1
      FROM news
      WHERE slug = $1
      AND ($2::INTEGER IS NULL OR news_id <> $2)
      LIMIT 1
    `,
    [slug, excludeNewsId]
  );

  return result.rowCount > 0;
}

async function getMaxDisplayOrder(dbClient) {
  const db = getDb(dbClient);

  const result = await db.query(
    `
      SELECT COALESCE(MAX(display_order), 0)::INTEGER AS max_display_order
      FROM news
    `
  );

  return result.rows[0].max_display_order;
}

async function searchNews({ search, page, limit }) {
  const offset = (page - 1) * limit;
  const searchTerm = search ? `%${search}%` : null;

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INTEGER AS total
      FROM news
      WHERE ($1::TEXT IS NULL OR title ILIKE $1 OR content ILIKE $1)
    `,
    [searchTerm]
  );

  const listResult = await pool.query(
  `
    SELECT
      news_id,
      title,
      content,
      img_desktop,
      img_mobile,
      youtube_url,
      external_url,
      slug,
      display_order,
      created_at
    FROM news
    WHERE (
      $1::TEXT IS NULL
      OR title ILIKE $1
      OR content ILIKE $1
      OR slug ILIKE $1
    )
    ORDER BY display_order ASC, news_id ASC
    LIMIT $2 OFFSET $3
  `,
  [searchTerm, limit, offset]
);

  return {
    total: countResult.rows[0].total,
    data: listResult.rows,
  };
}

async function updateNews(newsId, payload, dbClient) {
  const db = getDb(dbClient);

  const query = `
    UPDATE news
    SET
      title = $2,
      content = $3,
      img_desktop = $4,
      img_mobile = $5,
      youtube_url = $6,
      external_url = $7,
      slug = $8,
      display_order = $9
    WHERE news_id = $1
    RETURNING news_id, title, content, img_desktop, img_mobile, youtube_url, external_url, slug, display_order, created_at
  `;

  const values = [
    newsId,
    payload.title,
    payload.content,
    payload.img_desktop,
    payload.img_mobile,
    payload.youtube_url,
    payload.external_url,
    payload.slug,
    payload.display_order,
  ];

  const result = await db.query(query, values);
  return result.rows[0] || null;
}

async function deleteNews(newsId, dbClient) {
  const db = getDb(dbClient);

  const result = await db.query(
    `
      DELETE FROM news
      WHERE news_id = $1
      RETURNING news_id, img_desktop, img_mobile, display_order
    `,
    [newsId]
  );

  return result.rows[0] || null;
}

async function shiftDisplayOrderForInsert(displayOrder, dbClient) {
  const db = getDb(dbClient);

  await db.query(
    `
      UPDATE news
      SET display_order = display_order + 1
      WHERE display_order >= $1
    `,
    [displayOrder]
  );
}

async function shiftDisplayOrderForUpdate(currentOrder, nextOrder, dbClient) {
  const db = getDb(dbClient);

  if (nextOrder < currentOrder) {
    await db.query(
      `
        UPDATE news
        SET display_order = display_order + 1
        WHERE display_order >= $1
          AND display_order < $2
      `,
      [nextOrder, currentOrder]
    );
    return;
  }

  if (nextOrder > currentOrder) {
    await db.query(
      `
        UPDATE news
        SET display_order = display_order - 1
        WHERE display_order > $1
          AND display_order <= $2
      `,
      [currentOrder, nextOrder]
    );
  }
}

async function shiftDisplayOrderAfterDelete(displayOrder, dbClient) {
  const db = getDb(dbClient);

  await db.query(
    `
      UPDATE news
      SET display_order = display_order - 1
      WHERE display_order > $1
    `,
    [displayOrder]
  );
}

module.exports = {
  withTransaction,
  createNews,
  findNewsById,
  findNewsBySlug,
  existsSlug,
  getMaxDisplayOrder,
  searchNews,
  updateNews,
  deleteNews,
  shiftDisplayOrderForInsert,
  shiftDisplayOrderForUpdate,
  shiftDisplayOrderAfterDelete,
};
