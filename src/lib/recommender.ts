export interface ReviewRecord {
  user_id: string;
  item_type: "song" | "album";
  item_artist: string;
  rating: number; 
}

export interface CollaborativeArtistRec {
  artistName: string;
  score: number;
}

export class MusicRecommender {
  private reviews: ReviewRecord[];
  // userId -> (normalizedArtistName -> wycentrowana średnia ważona w skali -2..+2)
  private userArtistMatrix: Map<string, Map<string, number>> = new Map();
  // normalizedArtistName -> oryginalna nazwa artysty do zapytań Deezer
  private displayNames: Map<string, string> = new Map();

  constructor(reviews: ReviewRecord[]) {
    this.reviews = reviews;
    this.buildArtistMatrix();
  }

  private normalizeArtist(name: string): string {
    return name.trim().toLowerCase();
  }

  // Krok 1: Agregacja ocen piosenek (waga 1) i albumów (waga 3) na poziom artysty
  private buildArtistMatrix() {
    const tempScores = new Map<string, Map<string, { sum: number; weight: number }>>();

    for (const r of this.reviews) {
      if (!r.item_artist) continue;
      const artistKey = this.normalizeArtist(r.item_artist);
      if (!this.displayNames.has(artistKey)) {
        this.displayNames.set(artistKey, r.item_artist.trim());
      }

      if (!tempScores.has(r.user_id)) {
        tempScores.set(r.user_id, new Map());
      }
      const userMap = tempScores.get(r.user_id)!;

      const weight = r.item_type === "album" ? 3 : 1;
      const current = userMap.get(artistKey) ?? { sum: 0, weight: 0 };

      userMap.set(artistKey, {
        sum: current.sum + r.rating * weight,
        weight: current.weight + weight,
      });
    }

    // Wyliczenie średniej ważonej i centrowanie wokół 3
    for (const [userId, artists] of tempScores.entries()) {
      const normalized = new Map<string, number>();
      for (const [artistKey, data] of artists.entries()) {
        normalized.set(artistKey, data.sum / data.weight - 3);
      }
      this.userArtistMatrix.set(userId, normalized);
    }
  }

  // Krok 2: Podobieństwo kosinusowe między dwoma użytkownikami
  private cosineSimilarity(userA: string, userB: string): number {
    const mapA = this.userArtistMatrix.get(userA);
    const mapB = this.userArtistMatrix.get(userB);
    if (!mapA || !mapB) return 0;

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (const [artist, ratingA] of mapA.entries()) {
      normA += ratingA * ratingA;
      if (mapB.has(artist)) {
        dotProduct += ratingA * mapB.get(artist)!;
      }
    }

    for (const ratingB of mapB.values()) {
      normB += ratingB * ratingB;
    }

    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  // Krok 3: Generowanie rekomendacji Collaborative Filtering
  public recommend(targetUserId: string, limit = 6, minReviewsForCF = 3): CollaborativeArtistRec[] {
    const targetReviewCount = this.reviews.filter((r) => r.user_id === targetUserId).length;
    if (targetReviewCount < minReviewsForCF) {
      return [];
    }

    const targetRatings = this.userArtistMatrix.get(targetUserId);
    if (!targetRatings) return [];

    const candidateScores = new Map<string, { weightedSum: number; similaritySum: number }>();

    for (const [otherUserId, otherRatings] of this.userArtistMatrix.entries()) {
      if (otherUserId === targetUserId) continue;

      const similarity = this.cosineSimilarity(targetUserId, otherUserId);
      if (similarity <= 0.1) continue;

      for (const [artistKey, rating] of otherRatings.entries()) {
        // Polecamy tylko artystów nieocenionych przez użytkownika, z pozytywną oceną (> 3)
        if (!targetRatings.has(artistKey) && rating > 0) {
          const current = candidateScores.get(artistKey) ?? { weightedSum: 0, similaritySum: 0 };
          candidateScores.set(artistKey, {
            weightedSum: current.weightedSum + rating * similarity,
            similaritySum: current.similaritySum + similarity,
          });
        }
      }
    }

    const results: CollaborativeArtistRec[] = [];
    for (const [artistKey, data] of candidateScores.entries()) {
      results.push({
        artistName: this.displayNames.get(artistKey) ?? artistKey,
        score: Number((data.weightedSum / data.similaritySum + 3).toFixed(2)),
      });
    }

    return results.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}