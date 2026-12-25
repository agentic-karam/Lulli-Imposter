CREATE TYPE "public"."card_role" AS ENUM('player', 'imposter');--> statement-breakpoint
CREATE TYPE "public"."game_status" AS ENUM('lobby', 'active', 'finished');--> statement-breakpoint
CREATE TYPE "public"."round_outcome" AS ENUM('caught', 'escaped');--> statement-breakpoint
CREATE TYPE "public"."round_status" AS ENUM('live', 'finished', 'void');--> statement-breakpoint
CREATE TYPE "public"."slot_status" AS ENUM('pending', 'used', 'void');--> statement-breakpoint
CREATE TABLE "eliminations" (
	"round_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"sub_round" integer NOT NULL,
	CONSTRAINT "eliminations_round_id_player_id_pk" PRIMARY KEY("round_id","player_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"request_id" uuid NOT NULL,
	"status" "game_status" DEFAULT 'lobby' NOT NULL,
	"total_rounds" integer DEFAULT 8 NOT NULL,
	"next_game_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "games_code_unique" UNIQUE("code"),
	CONSTRAINT "games_request_id_unique" UNIQUE("request_id")
);
--> statement-breakpoint
CREATE TABLE "payouts" (
	"round_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"amount" integer NOT NULL,
	CONSTRAINT "payouts_round_id_player_id_pk" PRIMARY KEY("round_id","player_id"),
	CONSTRAINT "payouts_range" CHECK ("payouts"."amount" between 0 and 24)
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"token_hash" text NOT NULL,
	"is_host" boolean DEFAULT false NOT NULL,
	"seat_moves" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "players_game_name" UNIQUE("game_id","name_key")
);
--> statement-breakpoint
CREATE TABLE "round_cards" (
	"round_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"role" "card_role" NOT NULL,
	"content" text NOT NULL,
	"locked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "round_cards_round_id_player_id_pk" PRIMARY KEY("round_id","player_id")
);
--> statement-breakpoint
CREATE TABLE "rounds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"number" integer NOT NULL,
	"status" "round_status" DEFAULT 'live' NOT NULL,
	"sub_round" integer DEFAULT 1 NOT NULL,
	"outcome" "round_outcome",
	"slot_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	CONSTRAINT "rounds_slot_id_unique" UNIQUE("slot_id"),
	CONSTRAINT "rounds_game_seq" UNIQUE("game_id","seq")
);
--> statement-breakpoint
CREATE TABLE "schedule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"imposter_id" uuid NOT NULL,
	"word_id" integer NOT NULL,
	"status" "slot_status" DEFAULT 'pending' NOT NULL,
	CONSTRAINT "schedule_game_position" UNIQUE("game_id","position"),
	CONSTRAINT "schedule_game_word" UNIQUE("game_id","word_id")
);
--> statement-breakpoint
CREATE TABLE "words" (
	"id" serial PRIMARY KEY NOT NULL,
	"word" text NOT NULL,
	"category" text NOT NULL,
	CONSTRAINT "words_word_unique" UNIQUE("word")
);
--> statement-breakpoint
ALTER TABLE "eliminations" ADD CONSTRAINT "eliminations_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eliminations" ADD CONSTRAINT "eliminations_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_next_game_id_games_id_fk" FOREIGN KEY ("next_game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_cards" ADD CONSTRAINT "round_cards_round_id_rounds_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."rounds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "round_cards" ADD CONSTRAINT "round_cards_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_slot_id_schedule_id_fk" FOREIGN KEY ("slot_id") REFERENCES "public"."schedule"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_imposter_id_players_id_fk" FOREIGN KEY ("imposter_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_word_id_words_id_fk" FOREIGN KEY ("word_id") REFERENCES "public"."words"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payouts_player" ON "payouts" USING btree ("player_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cards_one_imposter" ON "round_cards" USING btree ("round_id") WHERE "round_cards"."role" = 'imposter';--> statement-breakpoint
CREATE UNIQUE INDEX "rounds_one_live" ON "rounds" USING btree ("game_id") WHERE "rounds"."status" = 'live';--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_game_imposter" ON "schedule" USING btree ("game_id","imposter_id") WHERE "schedule"."status" <> 'void';