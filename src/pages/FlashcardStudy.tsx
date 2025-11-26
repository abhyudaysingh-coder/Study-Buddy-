// @ts-nocheck
import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { GlassCard, GlassCardContent } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { RotateCcw, ChevronLeft, ChevronRight, Target, Zap, CheckCircle, ArrowLeft, TrendingUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const FlashcardStudy = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [studyStats, setStudyStats] = useState({ easy: 0, medium: 0, hard: 0 });
  const { toast } = useToast();

  const { data: flashcards, refetch } = useQuery({
    queryKey: ["flashcards-study", id],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("flashcards")
        .select("*, notes!inner(id, title)")
        .eq("notes.id", id)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const updateFlashcard = useMutation({
    mutationFn: async ({ flashcardId, difficulty }: { flashcardId: string; difficulty: "easy" | "medium" | "hard" }) => {
      const card = flashcards?.find((f) => f.id === flashcardId);
      if (!card) return;

      let newInterval = card.interval_days;
      let newEaseFactor = card.ease_factor;
      let newRepetitions = card.repetitions;

      if (difficulty === "easy") {
        newInterval = Math.round(card.interval_days * card.ease_factor * 1.3);
        newEaseFactor = Math.min(card.ease_factor + 0.15, 2.5);
        newRepetitions = card.repetitions + 1;
        setStudyStats(prev => ({ ...prev, easy: prev.easy + 1 }));
      } else if (difficulty === "medium") {
        newInterval = Math.round(card.interval_days * card.ease_factor);
        newRepetitions = card.repetitions + 1;
        setStudyStats(prev => ({ ...prev, medium: prev.medium + 1 }));
      } else {
        newInterval = 1;
        newEaseFactor = Math.max(card.ease_factor - 0.2, 1.3);
        newRepetitions = 0;
        setStudyStats(prev => ({ ...prev, hard: prev.hard + 1 }));
      }

      const nextReview = new Date();
      nextReview.setDate(nextReview.getDate() + newInterval);

      const { error } = await supabase
        .from("flashcards")
        .update({
          interval_days: newInterval,
          ease_factor: newEaseFactor,
          repetitions: newRepetitions,
          next_review: nextReview.toISOString(),
        })
        .eq("id", flashcardId);

      if (error) throw error;
    },
    onSuccess: () => {
      refetch();
      handleNext();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleNext = () => {
    if (flashcards && currentIndex < flashcards.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setIsFlipped(false);
    } else {
      toast({
        title: "Study session complete!",
        description: `You've reviewed all flashcards. Great work!`,
      });
      navigate("/flashcards");
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setIsFlipped(false);
    }
  };

  const handleDifficulty = (difficulty: "easy" | "medium" | "hard") => {
    if (flashcards && flashcards[currentIndex]) {
      updateFlashcard.mutate({ flashcardId: flashcards[currentIndex].id, difficulty });
    }
  };

  if (!flashcards || flashcards.length === 0) {
    return (
      <DashboardLayout>
        <div className="space-y-6 md:space-y-8 p-4 md:p-6">
          <div className="col-span-full flex flex-col items-center justify-center py-12 md:py-16 lg:py-24 text-center px-4">
            <div className="relative w-full">
              <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 blur-3xl animate-pulse-glow" />
              <GlassCard className="relative p-6 md:p-8 lg:p-12 max-w-lg mx-auto">
                <div className="space-y-4 md:space-y-6">
                  <Zap className="w-16 h-16 md:w-20 md:h-20 text-emerald-500 mx-auto animate-pulse" />
                  <div className="space-y-2 md:space-y-3">
                    <h3 className="text-xl md:text-2xl font-bold bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">
                      No flashcards yet
                    </h3>
                    <p className="text-muted-foreground text-sm md:text-base">
                      Create a note and generate flashcards from it to start studying!
                    </p>
                  </div>
                  <Button 
                    onClick={() => navigate("/notes")} 
                    className="gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:shadow-lg hover:shadow-emerald-500/50 text-white mt-2 md:mt-4"
                    size="lg"
                  >
                    <Target className="w-4 h-4 md:w-5 md:h-5" />
                    Go to Notes
                  </Button>
                </div>
              </GlassCard>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const currentCard = flashcards[currentIndex];
  const progress = ((currentIndex + 1) / flashcards.length) * 100;
  const noteTitle = currentCard.notes?.title || "Unknown Note";

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-6 md:space-y-8 p-4 sm:p-6 animate-fade-in-up">
        {/* Header with Green/Teal Theme */}
        <div className="relative">
          <div className="absolute -inset-4 bg-gradient-to-r from-emerald-500/20 via-green-600/20 to-teal-500/20 blur-3xl opacity-30 animate-pulse-glow" />
          <div className="relative glass rounded-2xl p-4 sm:p-6 border border-border/20 transition-all duration-300">
            <div className="flex items-center gap-4 mb-4">
              <Button
                variant="outline"
                onClick={() => navigate("/flashcards")}
                className="gap-2 glass"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
            </div>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold flex items-center gap-2 sm:gap-3 bg-gradient-to-r from-emerald-500 via-green-600 to-teal-500 bg-clip-text text-transparent">
                  <RotateCcw className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 text-emerald-500 animate-pulse" />
                  Study Session
                </h1>
                <p className="text-sm sm:text-base lg:text-lg text-muted-foreground">
                  {noteTitle}
                </p>
              </div>

              <div className="text-left sm:text-right">
                <div className="text-2xl sm:text-3xl font-bold bg-gradient-to-r from-emerald-500 to-teal-600 bg-clip-text text-transparent">
                  {currentIndex + 1}<span className="text-muted-foreground">/{flashcards.length}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">Cards completed</p>
              </div>
            </div>
          
            {/* Progress Bar with Green/Teal Theme */}
            <div className="space-y-2">
              <Progress 
                value={progress} 
                className="h-2.5 sm:h-3 bg-secondary/50 transition-all duration-300 [&>div]:bg-gradient-to-r [&>div]:from-emerald-500 [&>div]:to-teal-600" 
              />
              <div className="flex justify-between text-xs sm:text-sm text-muted-foreground">
                <span>{currentIndex + 1} reviewed</span>
                <span>{flashcards.length - currentIndex - 1} remaining</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3D Flip Card with FIXED Animation */}
        <div className="relative perspective-1000">
          <div 
            className={`flip-card-container ${isFlipped ? 'flipped' : ''}`}
            onClick={() => setIsFlipped(!isFlipped)}
          >
            {/* Front of Card (Question) */}
            <GlassCard 
              className={`flip-card-face flip-card-front absolute inset-0 h-[400px] sm:h-[450px] cursor-pointer border-2 border-emerald-500/20 shadow-lg shadow-emerald-500/20 relative overflow-hidden transition-all duration-500 hover:scale-[1.02] hover:-translate-y-1 hover:shadow-glow hover:shadow-emerald-500/40 hover:border-emerald-500/40`}
            >
              {/* Background Glow Effect */}
              <div className="absolute -inset-1 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 -z-10" />
              
              {/* Gradient Overlay */}
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 via-transparent to-teal-500/5 opacity-0 hover:opacity-100 transition-opacity duration-500" />
              
              <GlassCardContent className="pt-6 w-full h-full flex flex-col items-center justify-center relative z-10">
                <div className="text-center space-y-4 sm:space-y-6 px-4 sm:px-8">
                  <div className="flex items-center justify-center gap-2 text-xs sm:text-sm text-emerald-600 mb-2 sm:mb-4 animate-pulse">
                    <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="font-medium">Click to reveal answer</span>
                  </div>

                  <div className="text-xl sm:text-2xl md:text-3xl font-bold px-2 sm:px-4 leading-relaxed text-foreground hover:text-emerald-600 transition-colors duration-300">
                    {currentCard.front}
                  </div>

                  <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 transition-all duration-300">
                    <Target className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600" />
                    <span className="text-xs sm:text-sm font-medium text-emerald-600">Question</span>
                  </div>
                </div>
              </GlassCardContent>
            </GlassCard>

            {/* Back of Card (Answer) - FIXED */}
            <GlassCard 
              className={`flip-card-face flip-card-back absolute inset-0 h-[400px] sm:h-[450px] cursor-pointer border-2 border-teal-500/20 shadow-lg shadow-teal-500/20 relative overflow-hidden transition-all duration-500 hover:scale-[1.02] hover:-translate-y-1 hover:shadow-glow hover:shadow-teal-500/40 hover:border-teal-500/40`}
              style={{
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden'
              }}
            >
              {/* Background Glow Effect */}
              <div className="absolute -inset-1 bg-gradient-to-r from-teal-500/20 to-emerald-500/20 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 -z-10" />
              
              {/* Gradient Overlay */}
              <div className="absolute inset-0 bg-gradient-to-br from-teal-500/5 via-transparent to-emerald-500/5 opacity-0 hover:opacity-100 transition-opacity duration-500" />
              
              <GlassCardContent className="pt-6 w-full h-full flex flex-col items-center justify-center relative z-10">
                <div className="text-center space-y-4 sm:space-y-6 px-4 sm:px-8">
                  <div className="flex items-center justify-center gap-2 text-xs sm:text-sm text-teal-600 mb-2 sm:mb-4 animate-pulse">
                    <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className="font-medium">Rate your understanding</span>
                  </div>

                  <div className="text-xl sm:text-2xl md:text-3xl font-bold px-2 sm:px-4 leading-relaxed text-foreground hover:text-teal-600 transition-colors duration-300">
                    {currentCard.back}
                  </div>

                  <div className="inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-teal-500/10 border border-teal-500/20 transition-all duration-300">
                    <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 animate-pulse" />
                    <span className="text-xs sm:text-sm font-medium text-teal-600">Answer</span>
                  </div>
                </div>
              </GlassCardContent>
            </GlassCard>
          </div>
        </div>

        {/* Difficulty Rating Buttons with Green/Teal Theme */}
        {isFlipped && (
          <div className="grid grid-cols-3 gap-2 sm:gap-4 animate-fade-in">
            <Button
              onClick={() => handleDifficulty("hard")}
              variant="outline"
              size="lg"
              className="h-16 sm:h-20 flex flex-col gap-1 sm:gap-2 border-2 border-red-500/50 bg-red-500/5 text-red-600 hover:bg-red-500 hover:text-red-50 hover:scale-105 hover:shadow-glow transition-all duration-300 group"
            >
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-red-500 animate-pulse" />
                <span className="font-bold text-sm sm:text-lg">Hard</span>
              </div>
              <span className="text-[10px] sm:text-xs opacity-70 group-hover:opacity-100">Review tomorrow</span>
            </Button>
            <Button
              onClick={() => handleDifficulty("medium")}
              variant="outline"
              size="lg"
              className="h-16 sm:h-20 flex flex-col gap-1 sm:gap-2 border-2 border-yellow-500/50 bg-yellow-500/5 text-yellow-600 hover:bg-yellow-500 hover:text-yellow-50 hover:scale-105 hover:shadow-glow transition-all duration-300 group"
            >
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-yellow-500 animate-pulse" />
                <span className="font-bold text-sm sm:text-lg">Medium</span>
              </div>
              <span className="text-[10px] sm:text-xs opacity-70 group-hover:opacity-100">Review in 3 days</span>
            </Button>
            <Button
              onClick={() => handleDifficulty("easy")}
              variant="outline"
              size="lg"
              className="h-16 sm:h-20 flex flex-col gap-1 sm:gap-2 border-2 border-emerald-500/50 bg-emerald-500/5 text-emerald-600 hover:bg-emerald-500 hover:text-emerald-50 hover:scale-105 hover:shadow-glow transition-all duration-300 group"
            >
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-bold text-sm sm:text-lg">Easy</span>
              </div>
              <span className="text-[10px] sm:text-xs opacity-70 group-hover:opacity-100">Review in a week</span>
            </Button>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex justify-between gap-2 sm:gap-4">
          <Button
            variant="outline"
            size="lg"
            onClick={handlePrevious}
            disabled={currentIndex === 0}
            className="gap-1.5 sm:gap-2 glass border-border/50 hover:border-emerald-500/50 hover:bg-emerald-500/10 disabled:opacity-30 transition-all duration-300 flex-1 sm:flex-initial"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="hidden sm:inline">Previous</span>
            <span className="sm:hidden">Prev</span>
          </Button>

          <Button
            variant="outline"
            size="lg"
            onClick={handleNext}
            disabled={currentIndex === flashcards.length - 1}
            className="gap-1.5 sm:gap-2 glass border-border/50 hover:border-emerald-500/50 hover:bg-emerald-500/10 disabled:opacity-30 transition-all duration-300 flex-1 sm:flex-initial"
          >
            <span className="hidden sm:inline">Next</span>
            <span className="sm:hidden">Next</span>
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </Button>
        </div>

        {/* Study Progress Stats with Green/Teal Theme */}
        <GlassCard className="border-border/20 transition-all duration-300">
          <GlassCardContent className="pt-4 sm:pt-6">
            <div className="flex items-center gap-2.5 sm:gap-3 mb-3 sm:mb-4">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
                <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-foreground">Session Progress</h3>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-emerald-500/5 border border-emerald-500/20 transition-all duration-300 hover:bg-emerald-500/10 hover:border-emerald-500/30">
                <p className="text-[10px] sm:text-xs text-muted-foreground">Easy</p>
                <p className="text-xl sm:text-2xl font-bold text-emerald-600">{studyStats.easy}</p>
              </div>
              <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-yellow-500/5 border border-yellow-500/20 transition-all duration-300 hover:bg-yellow-500/10 hover:border-yellow-500/30">
                <p className="text-[10px] sm:text-xs text-muted-foreground">Medium</p>
                <p className="text-xl sm:text-2xl font-bold text-yellow-600">{studyStats.medium}</p>
              </div>
              <div className="space-y-0.5 sm:space-y-1 p-2.5 sm:p-4 rounded-lg bg-red-500/5 border border-red-500/20 transition-all duration-300 hover:bg-red-500/10 hover:border-red-500/30">
                <p className="text-[10px] sm:text-xs text-muted-foreground">Hard</p>
                <p className="text-xl sm:text-2xl font-bold text-red-600">{studyStats.hard}</p>
              </div>
            </div>
          </GlassCardContent>
        </GlassCard>
      </div>
    </DashboardLayout>
  );
};

export default FlashcardStudy;
