"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";

export interface ReviewItem {
  id: number;
  type: "song" | "album";
  title: string;
  artist: string;
  cover: string;
  albumTitle?: string;
}

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: ReviewItem;
  onReviewSaved?: (rating: number) => void;
}

export default function ReviewModal({ isOpen, onClose, item, onReviewSaved }: ReviewModalProps) {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewText, setReviewText] = useState("");
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [alreadyReviewed, setAlreadyReviewed] = useState(false);
  const [checkingReview, setCheckingReview] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    async function checkExistingReview() {
      setCheckingReview(true);
      setAlreadyReviewed(false);
      setError(null);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) {
        setCheckingReview(false);
        return;
      }

      const { data } = await supabase
      .from("reviews")
      .select("id")
      .eq("user_id", user.id)
      .eq("item_id", item.id.toString())
      .eq("item_type", item.type)
      .maybeSingle();

    if (!cancelled) {
      setAlreadyReviewed(Boolean(data));
      setCheckingReview(false);
    }
  }
  
  checkExistingReview();
  return () => {
    cancelled = true;
  };
}, [isOpen, item.id, item.type]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) {
      setError("Please select a rating (stars)!");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      setError("You must be logged in to leave a review.");
      setIsSubmitting(false);
      return;
    }

    const { error: dbError } = await supabase
      .from("reviews")
      .insert({
        user_id: user.id,
        item_id: item.id.toString(),
        item_type: item.type,
        rating: rating,
        review_text: reviewText,
        item_title: item.title,
        item_artist: item.artist,
        item_cover: item.cover,
        item_album: item.albumTitle || null
      });

    if (dbError) {
      console.error(dbError);
      setError("Something went wrong. Try again.");
    } else {
      setSuccess(true);
      onReviewSaved?.(rating);
      setTimeout(() => {
        setSuccess(false);
        setRating(0);
        setReviewText("");
        onClose();
      }, 2000);
    }
    
    setIsSubmitting(false);
  };

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
      <div className="bg-[#050A15] border border-effect/50 p-6 w-full max-w-2xl flex flex-col relative">
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 text-text/50 hover:text-effect transition-colors font-orbitron text-[20px]"
        >
          X
        </button>

        <h2 className="font-orbitron font-bold text-[24px] text-text uppercase mb-6">
          Rate {item.type === "album" ? "Album" : "Song"}
        </h2>

        <div className="flex gap-4 mb-6 p-4 bg-effect/5 border border-effect/20">
          <div className="relative w-16 h-16 border border-brand/30 shrink-0">
            <Image 
              src={item.cover || "/hero-image.jpg"} 
              alt={item.title} 
              fill 
              className="object-cover" 
            />
          </div>
          <div className="flex flex-col justify-center">
            <h3 className="font-orbitron font-bold text-[18px] text-text">{item.title}</h3>
            <p className="font-orbit text-[14px] text-text/70">{item.artist}</p>
          </div>
        </div>

        {checkingReview ? (
          <div className="py-10 text-center">
            <p className="font-orbit text-text/70">Checking...</p>
          </div>
      ) : alreadyReviewed ? (
        <div className="py-10 text-center flex flex-col items-center gap-3">
          <h3 className="font-orbitron text-effect text-[20px]">Already Reviewed</h3>
          <p className="font-orbit text-text/80 text-[14px]">
            You have already rated this {item.type}. You can view your review in your Library.
          </p>
        </div>

        ) : success ? (
          <div className="py-10 text-center">
            <h3 className="font-orbitron text-effect text-[20px] mb-2">Review Logged!</h3>
            <p className="font-orbit text-text/80">Your rating has been saved to your profile.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <label className="font-orbit text-[14px] text-text uppercase tracking-wide">
                Your Rating
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="focus:outline-none"
                  >
                    <svg
                      className={`w-10 h-10 transition-colors ${
                        star <= (hoverRating || rating) ? "text-effect" : "text-text/20"
                      }`}
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-orbit text-[14px] text-text uppercase tracking-wide">
                Review (Optional)
              </label>
              <textarea 
                rows={4}
                maxLength={500}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Write your thoughts here..."
                className="w-full bg-transparent border border-effect/40 rounded-sm p-4 text-text font-orbit focus:outline-none focus:border-effect transition-colors placeholder:text-text/30 resize-none"
              />
            </div>

            {error && <p className="text-red-500 font-orbit text-[14px]">{error}</p>}

            <div className="flex justify-end mt-2">
              <button 
                type="submit" 
                disabled={isSubmitting}
                className="h-12 px-8 bg-brand hover:text-effect text-white font-orbitron font-bold text-[16px] uppercase rounded-sm border border-effect/40 hover:border-effect transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                {isSubmitting ? "Saving..." : "Save Review"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}