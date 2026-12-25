#include "RVLegends.h"
#include "RVFigure.h"

const TArray<FRVLegend>& RVLegends::List()
{
	static const TArray<FRVLegend> All = {
		{TEXT("tara"), TEXT("Tara Sawant"), TEXT("The Mist"), TEXT("vayu"), TEXT("varandha.down"), TEXT("0=7 1=5 2=5 3=4 5=3 6=2 7=3 8=2 9=3 10=8 13=3 15=4 16=2 17=2"), TEXT("MH 07 NO 1"),
			TEXT("gender=1 skin=2 hair=5 hairTint=0 top=4 jacket=6 accent=1 trousers=6 shoes=6 gloves=6"), 1.0, .5, 1.0, TEXT("You will see my lights once. After that, only mist."), TEXT("Late on the brakes, never wrong twice"),
			{TEXT("Hush. You will only hear the rain now."), TEXT("Good. I was getting lonely up front."), TEXT("Follow the tail lights, if you can still see them."), TEXT("Close enough to read my plate? Read it well."), TEXT("The mist hides walls too."), TEXT("Half the ghat is gone. So is my patience."), TEXT("Last bends. This is where the others gave up."), TEXT("The board stays as it is. Come back when the fog lifts."), TEXT("Nobody has done that in six monsoons. The mountain is yours.")}},
		{TEXT("rane"), TEXT("Rudra Rane"), TEXT("Thunder"), TEXT("rudra"), TEXT("gaganbawada.up"), TEXT("0=1 1=3 2=2 3=2 5=3 6=2 7=3 8=1 9=3 10=10 15=3 16=3 17=2"), TEXT("MH 09 V8"),
			TEXT("skin=3 hair=3 beard=4 top=3 jacket=6 accent=1 trousers=2 shoes=1 gloves=1"), .94, .7, 1.05, TEXT("Two ghats, one breath. Try to keep up on the straights."), TEXT("All power, all noise"),
			{TEXT("Hear that? That was all eight of them."), TEXT("Enjoy it. The next straight is mine."), TEXT("Shall I wait at the tea stall?"), TEXT("Any closer and you pay for the exhaust."), TEXT("The wall wins that one every time."), TEXT("Half way, and she is only just warm."), TEXT("Full throttle from here. No excuses."), TEXT("Thunder first, applause after."), TEXT("Beaten by a quieter car. Do not tell my neighbours.")}},
		{TEXT("kabir"), TEXT("Kabir Naik"), TEXT("Kaze"), TEXT("kaze"), TEXT("bhuibawada.down"), TEXT("0=6 1=2 2=3 3=2 5=3 6=2 7=3 8=2 9=2 10=9 13=4 15=2 16=2 17=3"), TEXT("KA 22 DRIFT"),
			TEXT("skin=0 hair=8 hairTint=0 top=0 jacket=5 accent=1 trousers=0 shoes=3 gloves=2 glasses=4"), .9, 1.0, 1.08, TEXT("Straight is boring. I take the bends sideways."), TEXT("Drifts every hairpin"),
			{TEXT("Sideways and still faster. Sorry!"), TEXT("Clean pass. Boring, but clean."), TEXT("I have time to draw a figure of eight up here."), TEXT("Careful, my smoke gets in your eyes."), TEXT("That was a drift? That was a crash with style."), TEXT("Half way. My rear tyres are half gone too."), TEXT("Last hairpins. Watch the angle."), TEXT("Straight lines lose. Remember that."), TEXT("You kept it straight and you won. I need to think about my life.")}},
		{TEXT("vidya"), TEXT("Vidya Kulkarni"), TEXT("Volt"), TEXT("bijli"), TEXT("tamhini.up"), TEXT("0=14 1=5 3=3 5=3 7=2 8=2 9=3 10=6 13=3 16=1 17=2"), TEXT("MH 12 EV"),
			TEXT("gender=1 skin=4 hair=10 hairTint=8 top=0 jacket=11 accent=3 trousers=2 shoes=0 gloves=4 glasses=2"), .86, .15, 1.0, TEXT("No noise. No warning. Look in your mirror now."), TEXT("Quick out of every bend"),
			{TEXT("No sound at all, right? That is the point."), TEXT("Fine. I was saving battery."), TEXT("Range is not my problem. You are."), TEXT("You are using more fuel than sense."), TEXT("Zero to wall in three seconds."), TEXT("Fifty percent of the road, seventy percent battery."), TEXT("Sport mode. Goodbye."), TEXT("Silent win. The best kind."), TEXT("Overtaken by pistons. I will be updating my software.")}},
		{TEXT("zoya"), TEXT("Zoya Shaikh"), TEXT("Storm"), TEXT("toofan"), TEXT("tamhini.down"), TEXT("0=5 1=1 2=2 3=2 5=2 6=2 7=3 8=2 9=3 10=10 13=2 15=4 16=2 17=2"), TEXT("MH 14 RS"),
			TEXT("gender=1 skin=0 hair=6 hairTint=2 top=4 jacket=4 accent=6 trousers=6 shoes=6 gloves=6"), .8, .35, 1.0, TEXT("I learned these roads in the monsoon. Dry is a holiday."), TEXT("Smooth, and very fast downhill"),
			{TEXT("You brake too early. Everyone does."), TEXT("Nice line. I taught that line to someone once."), TEXT("Still there? The mirror says no."), TEXT("Do not copy my line. It needs nerves."), TEXT("Gentle hands. The road is not your enemy."), TEXT("Half way down, and the good part starts now."), TEXT("Last corners. Let the car breathe."), TEXT("The storm passed. You did not."), TEXT("You drove that like rain. I have nothing to teach you.")}},
		{TEXT("neil"), TEXT("Neil D'Souza"), TEXT("Skyline"), TEXT("skynix"), TEXT("karul.down"), TEXT("0=11 1=3 2=2 3=1 5=2 6=2 7=2 8=2 9=2 15=1 16=1 17=1"), TEXT("GA 03 SKY"),
			TEXT("skin=1 hair=4 hairTint=0 top=2 jacket=1 accent=0 trousers=4 shoes=5 gloves=5"), .74, .6, 1.0, TEXT("Came up from Goa for the bends. Stayed for the winning."), TEXT("Clean lines, sudden slides"),
			{TEXT("Coming through, my friend. Beach is this way."), TEXT("Oho! Somebody had breakfast."), TEXT("I will order you a coffee at the top."), TEXT("You like my tail lights? Original, from Goa."), TEXT("That barrier has my paint on it as well. Join the club."), TEXT("Half done. Still no traffic police."), TEXT("Last bit. Now I get serious."), TEXT("Good race! The next fish thali is on you."), TEXT("Fair and square. The thali is on me.")}},
		{TEXT("rocky"), TEXT("Rocky Pinto"), TEXT("Old School"), TEXT("e30"), TEXT("karul.up"), TEXT("0=0 1=6 2=3 3=1 5=3 6=1 7=2 8=2 9=2 12=3 13=4 15=2 16=1"), TEXT("GA 01 1989"),
			TEXT("skin=3 hair=7 hairTint=4 beard=1 top=3 jacket=12 accent=0 trousers=4 shoes=4 glasses=1 gloves=3"), .7, .85, 1.12, TEXT("They stopped making cars like this. They stopped making drivers too."), TEXT("Handbrake first, brakes second"),
			{TEXT("Thirty five years old and still passing you."), TEXT("Computers do your braking, I suppose."), TEXT("No traction control, no problem, no you."), TEXT("Back off. These bumpers are out of production."), TEXT("In my day we steered before the wall."), TEXT("Half way. She has never overheated. Almost never."), TEXT("Last stretch. Third gear, foot flat."), TEXT("Old school wins. Class dismissed."), TEXT("Well driven. Your car has no soul, but you do.")}},
		{TEXT("pinky"), TEXT("Pinky Jadhav"), TEXT("Pit Stop"), TEXT("hatch"), TEXT("bhuibawada.up"), TEXT("0=1 1=1 2=4 3=2 5=2 6=1 7=2 8=1 9=2 10=6 13=2 15=1 16=1 17=1"), TEXT("MH 07 PIT"),
			TEXT("gender=1 skin=2 hair=2 hairTint=6 top=1 jacket=8 accent=0 trousers=0 shoes=3 gloves=2"), .64, .4, 1.08, TEXT("Built this engine myself. Hear that? Exactly."), TEXT("Tidy, and hard to shake off"),
			{TEXT("I built this one. What did you do, download yours?"), TEXT("Okay, that sounded healthy. Service it soon."), TEXT("I could change a spark plug and still win."), TEXT("You want to see the engine? Buy a ticket."), TEXT("I fix that sort of thing. Nine to six, closed on Mondays."), TEXT("Half way. Oil pressure perfect, thanks for asking."), TEXT("Final kilometre. Listen to her sing."), TEXT("Told you. Hand built."), TEXT("Hm. I am opening that engine again tonight.")}},
		{TEXT("meera"), TEXT("Meera Desai"), TEXT("High Ground"), TEXT("suv"), TEXT("amba.up"), TEXT("0=4 1=3 5=2 6=2 7=2 8=2 9=2 13=1 16=1 17=1"), TEXT("MH 08 GHAT"),
			TEXT("gender=1 skin=3 hair=6 hairTint=0 hat=1 top=1 jacket=2 accent=2 trousers=1 shoes=4 gloves=3"), .57, .1, 1.18, TEXT("Forest officer by day. I know what waits behind each bend."), TEXT("Steady, and never tired"),
			{TEXT("Keep left, please. Officer coming through."), TEXT("Go on then. Mind the monkeys."), TEXT("I know every tree here. You will meet one of them."), TEXT("Tailgating in a forest zone. That is a fine."), TEXT("I hope that was not a protected tree."), TEXT("Half way. The leopard corner is next. Not joking."), TEXT("Nearly there. Do not feed anything."), TEXT("The forest always wins. I only work for it."), TEXT("Fast and careful. I may still write you a ticket.")}},
		{TEXT("bhau"), TEXT("Bhau Patil"), TEXT("Overload"), TEXT("bhaar"), TEXT("kumbharli.up"), TEXT("0=9 1=3 5=3 6=2 7=1 8=1 9=2 13=1 15=1"), TEXT("MH 10 HORN"),
			TEXT("skin=5 hair=3 beard=1 hat=2 top=1 jacket=13 accent=2 trousers=1 shoes=4 gloves=0"), .5, .3, 1.2, TEXT("Horn OK please. I am not moving over."), TEXT("Wide car, narrow road"),
			{TEXT("HORN OK PLEASE!"), TEXT("Go, go. Uphill you will cry."), TEXT("Twenty tons of onions, and still in front."), TEXT("Read the back of my truck: keep distance."), TEXT("Dent is nothing. Dent is decoration."), TEXT("Half way. Chai stop? No? Fine."), TEXT("Last climb. Low gear, high volume."), TEXT("Slow and steady? No. Just wide."), TEXT("Arre! Next time I am leaving the onions at home.")}},
		{TEXT("chotu"), TEXT("Chotu Mhatre"), TEXT("Lemon"), TEXT("chimni"), TEXT("kumbharli.down"), TEXT("0=5 1=1 3=1 5=2 6=1 7=1 8=1 9=1 10=6"), TEXT("MH 06 NIMBU"),
			TEXT("skin=1 hair=1 hairTint=0 top=1 jacket=4 accent=6 trousers=2 shoes=0 gloves=1 mood=1"), .44, .5, 1.12, TEXT("Small car, big heart! Also, small brakes..."), TEXT("Cheeky on the inside"),
			{TEXT("Beep beep! Small car coming through!"), TEXT("Hey! I was using that corner!"), TEXT("Where are you? Did you stop for a photo?"), TEXT("Do not push! She is only eight hundred kilos!"), TEXT("Ha! Even my car knows walls are hard."), TEXT("Half way! My legs are cramping in here."), TEXT("Last bend! I can smell the winning!"), TEXT("Lemon power! Freshly squeezed!"), TEXT("Okay okay, you win. Can I sit in your car?")}},
		{TEXT("bablu"), TEXT("Bablu Kadam"), TEXT("Meter Down"), TEXT("taxi"), TEXT("amboli.up"), TEXT("5=2 6=1 7=1 8=1 9=1 15=1"), TEXT("MH 01 TAXI"),
			TEXT("skin=5 hair=3 hairTint=4 beard=1 top=1 jacket=14 accent=0 trousers=3 shoes=2 gloves=0"), .36, 0, 1.15, TEXT("Amboli? Full meter plus return fare, sheth."), TEXT("Knows the short way"),
			{TEXT("Meter is running, sheth."), TEXT("Overtaking a taxi? Very brave."), TEXT("Passenger is in a hurry. The passenger is me."), TEXT("No free lift! Get off my bumper."), TEXT("That will be extra. Damage charge."), TEXT("Half fare done. Half remaining."), TEXT("Last stop coming. Please have change ready."), TEXT("Full fare plus return. Thank you, come again."), TEXT("No charge today, sheth. You drive better than my cousin.")}},
	};
	return All;
}

FRVCard RVLegends::Card(const FRVLegend& L)
{
	FRVCard C;
	C.Name = L.Name; C.Car = L.Car;
	auto Each = [](const TCHAR* Text, TFunctionRef<void(const FString&, int32)> Do)
	{
		TArray<FString> Words;
		FString(Text).ParseIntoArray(Words, TEXT(" "));
		for (const FString& W : Words) { FString A, B; if (W.Split(TEXT("="), &A, &B)) Do(A, FCString::Atoi(*B)); }
	};
	const FRVFleet& F = FRVFleet::Get();
	const int32 Car = F.Find(C.Car);
	Each(L.Build, [&](const FString& Row, int32 V) { const int32 R = FCString::Atoi(*Row); if (R >= 0 && R < RVPart::Plate && V < F.Labels(Car, R).Num()) C.Build.Part[R] = V; });
	C.Build.Plate = RV::CleanPlate(L.Plate);
	C.Build.Gift = int32(&L - List().GetData()) + 1; // the part that can be won from them
	Each(L.Look, [&](const FString& Row, int32 V) { C.Look.Add(Row, V); });
	return C;
}
