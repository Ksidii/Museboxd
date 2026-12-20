import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { MusicRecommender, ReviewRecord } from "@/lib/recommender";

interface DeezerArtist {
  id: number;
  name: string;
  picture_medium: string;
  picture_xl: string;
}

interface DeezerAlbum {
  id: number;
  title: string;
  cover_medium: string;
  cover_xl: string;
  record_type?: string;
}

interface RecommendedArtist {
  id: string;
  name: string;
  picture: string;
  source: "collaborative" | "content-based";
  score?: number;
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const response = await fetch(url, { next: { revalidate: 3600 } });
  if (!response.ok) return null;
  return response.json() as Promise<T>;
}

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId") ?? "";
  const artistsParam = request.nextUrl.searchParams.get("artists") ?? "";
  const excludeParam = request.nextUrl.searchParams.get("exclude") ?? "";
  const excludeArtistsParam = request.nextUrl.searchParams.get("excludeArtists") ?? "";

  const seedArtists = artistsParam
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 3);

  const excludedIds = new Set(excludeParam.split(",").filter(Boolean));
  const excludedArtistNames = new Set(
    [...seedArtists, ...excludeArtistsParam.split(",")]
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean)
  );

  const finalArtists: RecommendedArtist[] = [];
  const addedArtistIds = new Set<string>();

  // === WARSTWA 1: COLLABORATIVE FILTERING (Supabase + Cosine Similarity) ===
  if (userId) {
    const { data: allReviews } = await supabase
      .from("reviews")
      .select("user_id, item_type, item_artist, rating");

    if (allReviews && allReviews.length > 0) {
      const recommender = new MusicRecommender(allReviews as ReviewRecord[]);
      const cfResults = recommender.recommend(userId, 6);

      if (cfResults.length > 0) {
        const cfDeezerMatches = await Promise.all(
          cfResults.map(async (rec) => {
            const res = await fetchJson<{ data: DeezerArtist[] }>(
              `https://api.deezer.com/search/artist?q=${encodeURIComponent(rec.artistName)}&limit=1`
            );
            const artist = res?.data?.[0];
            if (!artist) return null;
            return {
              id: artist.id.toString(),
              name: artist.name,
              picture: artist.picture_xl || artist.picture_medium,
              source: "collaborative" as const,
              score: rec.score,
            };
          })
        );

        for (const artist of cfDeezerMatches) {
          if (!artist) continue;
          if (excludedArtistNames.has(artist.name.toLowerCase())) continue;
          if (addedArtistIds.has(artist.id)) continue;

          addedArtistIds.add(artist.id);
          finalArtists.push(artist);
        }
      }
    }
  }

  const cfCount = finalArtists.length;

  // === WARSTWA 2: CONTENT-BASED FALLBACK (Cold Start / dopełnienie do 6) ===
  if (finalArtists.length < 6 && seedArtists.length > 0) {
    const artistSearchResults = await Promise.all(
      seedArtists.map(async (artistName) => {
        const res = await fetchJson<{ data: DeezerArtist[] }>(
          `https://api.deezer.com/search/artist?q=${encodeURIComponent(artistName)}&limit=1`
        );
        return res?.data?.[0]?.id ?? null;
      })
    );

    const seedArtistIds = artistSearchResults.filter((id): id is number => Boolean(id));

    const relatedResponses = await Promise.all(
      seedArtistIds.map(async (artistId, seedIndex) => {
        const res = await fetchJson<{ data: DeezerArtist[] }>(
          `https://api.deezer.com/artist/${artistId}/related?limit=6`
        );
        return { seedIndex, artists: res?.data ?? [] };
      })
    );

    const scoredFallback = new Map<
      number,
      { artist: DeezerArtist; score: number; firstSeedIndex: number }
    >();

    for (const { seedIndex, artists } of relatedResponses) {
      artists.forEach((artist, rankIndex) => {
        if (excludedArtistNames.has(artist.name.toLowerCase())) return;
        if (addedArtistIds.has(artist.id.toString())) return;

        const rankBonus = (6 - rankIndex) * 0.1;
        const existing = scoredFallback.get(artist.id);
        if (existing) {
          existing.score += 1 + rankBonus;
        } else {
          scoredFallback.set(artist.id, {
            artist,
            score: 1 + rankBonus,
            firstSeedIndex: seedIndex,
          });
        }
      });
    }

    const sortedFallback = Array.from(scoredFallback.values()).sort(
      (a, b) => b.score - a.score || a.firstSeedIndex - b.firstSeedIndex
    );

    for (const entry of sortedFallback) {
      if (finalArtists.length >= 6) break;
      const id = entry.artist.id.toString();
      if (addedArtistIds.has(id)) continue;

      addedArtistIds.add(id);
      finalArtists.push({
        id,
        name: entry.artist.name,
        picture: entry.artist.picture_xl || entry.artist.picture_medium,
        source: "content-based",
      });
    }
  }

  // === KROK 3: DOBIERANIE PEŁNYCH ALBUMÓW ===
  const topArtistsForAlbums = finalArtists.slice(0, 4);

  const albumResponses = await Promise.all(
    topArtistsForAlbums.map(async (artist) => {
      const res = await fetchJson<{ data: DeezerAlbum[] }>(
        `https://api.deezer.com/artist/${artist.id}/albums?limit=6`
      );
      const allReleases = res?.data ?? [];
      const fullAlbums = allReleases.filter((a) => a.record_type === "album");
      const chosen = (fullAlbums.length > 0 ? fullAlbums : allReleases).slice(0, 2);

      return chosen.map((album) => ({
        id: album.id.toString(),
        title: album.title,
        artist: artist.name,
        cover: album.cover_xl || album.cover_medium,
      }));
    })
  );

  const seenAlbumIds = new Set<string>();
  const recommendedAlbums = albumResponses
    .flat()
    .filter((album) => {
      if (excludedIds.has(album.id) || seenAlbumIds.has(album.id)) return false;
      seenAlbumIds.add(album.id);
      return true;
    })
    .slice(0, 6);

  const strategy =
    cfCount === 0
      ? "content-based"
      : cfCount === finalArtists.length
        ? "collaborative"
        : "hybrid";

  return NextResponse.json({
    strategy,
    artists: finalArtists,
    albums: recommendedAlbums,
  });
}