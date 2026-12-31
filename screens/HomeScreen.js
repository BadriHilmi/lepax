import { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Bell,
  ChartNoAxesColumn,
  CalendarDays,
  ChevronRight,
  MapPin,
  Monitor,
  SlidersHorizontal,
} from "lucide-react-native";
import useLocationAccess from "../components/useLocationAccess";
import { rsvp } from "../firebase/plans";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";
import { usePlans } from "../context/PlansContext";
import { useChatPreviews } from "../context/ChatPreviewContext";
import { ChatPeek } from "../components/PlanChat";
import { canChat } from "../utils/chat";
import { useToast } from "../context/ToastContext";
import AppButton from "../components/ui/AppButton";
import AppSheet from "../components/ui/AppSheet";
import LoadNotice from "../components/ui/LoadNotice";
import AppLoader from "../components/ui/AppLoader";
import { C, Families, Brutalist, VIBES, Touch } from "../constants/theme";
import Avatar from "../components/Avatar";
import VibeTag from "../components/VibeTag";
import { countdown, distanceKm, matchesDay } from "../utils/plans";
import { openTopics, activityResult, canVote } from "../utils/polls";

const mascot = require("../assets/jom.png");
const dateLabel = (date) =>
  date
    ? new Date(date).toLocaleString([], {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "Date TBD";

function Options({ choices, value, onChange }) {
  return (
    <View style={s.wrap}>
      {choices.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityState={{ selected: item === value }}
          onPress={() => onChange(item)}
          style={[s.pill, item === value && s.selected]}
        >
          <Text style={s.small}>{item}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function PlanCard({ plan, open, openChat, km, onVibe }) {
  const { user, profile } = useAuth();
  const { friends, now } = usePlans();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const host = plan.hostId === user.uid;
  const polls = openTopics(plan, now);
  const pendingVote = polls.some((k) => plan[k].votes[user.uid] == null);
  const activity = activityResult(plan);
  const people = plan.joinedBy ?? [];
  const joined = people.includes(user.uid);
  const full = !!plan.capacity && people.length >= plan.capacity;
  const canJoin = !full && !host && !joined && Date.parse(plan.date) >= now;
  const known = [profile, ...friends]
    .filter((p) => people.includes(p.uid))
    .slice(0, 3);
  if (
    known.length < 3 &&
    people.includes(plan.hostId) &&
    !known.some((p) => p.uid === plan.hostId)
  ) {
    known.unshift({
      uid: plan.hostId,
      username: plan.hostUsername,
      avatarUrl: plan.hostAvatarUrl,
    });
  }
  async function join() {
    if (busy || !canJoin) return;
    setBusy(true);
    try {
      await rsvp(db, plan.id, user.uid, "going");
      showToast("You're going!", "success");
    } catch (error) {
      showToast(
        error.message === "This plan is full."
          ? error.message
          : "Couldn't join. Try again.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={s.card}>
      <Pressable onPress={open} accessibilityRole="button" style={s.stack}>
        <View style={s.row}>
          <Avatar
            size={30}
            uri={
              (host ? profile : friends.find((p) => p.uid === plan.hostId))
                ?.avatarUrl ?? plan.hostAvatarUrl
            }
            username={plan.hostUsername}
          />
          <Text style={[s.small, s.flex]} numberOfLines={1}>
            {host ? "Hosted by you" : "@" + plan.hostUsername}
          </Text>
          {km != null && (
            <Text style={s.distance}>
              {km < 1 ? Math.round(km * 1000) + " m" : km.toFixed(1) + " km"}
            </Text>
          )}
          <ChevronRight size={18} color={C.ink} />
        </View>
        <Text style={s.title} numberOfLines={2}>
          {plan.title}
        </Text>
        {!!activity && <Text style={s.small}>Activity · {activity}</Text>}
        {!!polls.length && (
          <View
            style={[
              s.row,
              { backgroundColor: C.sun, borderRadius: 10, padding: 9 },
            ]}
          >
            <ChartNoAxesColumn color={C.ink} size={17} />
            <Text style={[s.small, s.flex]}>
              {polls.length} open {polls.length === 1 ? "poll" : "polls"} ·{" "}
              {pendingVote
                ? canVote(plan, user.uid)
                  ? "Vote now"
                  : "View polls"
                : "Voted"}{" "}
              →
            </Text>
          </View>
        )}
        <View style={s.row}>
          <CalendarDays color={C.accent} size={16} />
          <Text style={[s.small, s.flex]}>{dateLabel(plan.date)}</Text>
        </View>
        <View style={s.row}>
          {plan.mode === "online" ? (
            <Monitor color={C.primary} size={16} />
          ) : (
            <MapPin color={C.primary} size={16} />
          )}
          <Text style={[s.body, s.flex]} numberOfLines={2}>
            {plan.mode === "online" ? "Online · " : ""}
            {plan.location || "Location TBD"}
          </Text>
        </View>
      </Pressable>
      {!!plan.vibes?.length && (
        <View style={s.wrap}>
          {plan.vibes.slice(0, 3).map((tag) => (
            <VibeTag
              key={tag}
              label={tag}
              onPress={onVibe ? () => onVibe(tag) : undefined}
            />
          ))}
        </View>
      )}
      {plan.forks > 0 && (
        <Text style={s.distance}>
          {plan.forks} {plan.forks === 1 ? "copy" : "copies"}
        </Text>
      )}
      {canChat(plan, user.uid) && <ChatPeek plan={plan} onPress={openChat} />}
      <View style={[s.row, s.footer]}>
        {!!known.length && (
          <View style={{ flexDirection: "row", paddingLeft: 8 }}>
            {known.map((person) => (
              <View key={person.uid} style={{ marginLeft: -8 }}>
                <Avatar
                  uri={person.avatarUrl}
                  username={person.username}
                  size={26}
                />
              </View>
            ))}
          </View>
        )}
        <Text style={[s.small, { flexGrow: 1, flexBasis: 72 }]}>
          {people.length}
          {plan.capacity ? "/" + plan.capacity : ""} going
        </Text>
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          onPress={canJoin ? join : open}
          style={[s.action, !canJoin && { backgroundColor: C.surfaceWarm }]}
        >
          {busy ? (
            <AppLoader color={C.surface} accessibilityLabel="Joining plan" />
          ) : (
            <Text style={[s.small, canJoin && { color: C.surface }]}>
              {canJoin
                ? "Join plan"
                : host
                  ? plan.date
                    ? "View plan"
                    : "Draft"
                  : joined
                    ? "Joined ✓"
                    : full
                      ? "Full"
                      : "View plan"}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function Feed({
  tab,
  data,
  navigation,
  onVibe,
  empty,
  action,
  onAction,
  header,
}) {
  const { statuses, refresh } = usePlans();
  const status = statuses[tab === "Unread" ? "Upcoming" : tab];
  const loading = status === "loading";
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (!loading) setRefreshing(false);
  }, [loading, refreshing]);
  return (
    <FlatList
      style={s.flex}
      data={data}
      keyExtractor={(item) => item.id}
      contentContainerStyle={s.feed}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        refresh();
      }}
      ListHeaderComponent={
        <View style={s.stack}>
          {header}
          {!refreshing && (
            <LoadNotice
              status={status}
              subject="plans"
              hasData={!!data.length}
              retry={refresh}
            />
          )}
        </View>
      }
      renderItem={({ item }) => (
        <PlanCard
          plan={item}
          km={item.km}
          onVibe={onVibe}
          open={() => navigation.navigate("PlanDetail", { planId: item.id })}
          openChat={() =>
            navigation.navigate("PlanDetail", {
              planId: item.id,
              openChat: true,
            })
          }
        />
      )}
      ListEmptyComponent={
        refreshing || status !== "ready" ? null : (
          <View style={s.empty}>
            <Image
              source={mascot}
              style={[
                s.logo,
                { width: 64, height: 64, transform: [{ rotate: "-8deg" }] },
              ]}
            />
            <Text style={[s.title, { textAlign: "center" }]}>{empty}</Text>
            <Pressable
              accessibilityRole="button"
              style={s.action}
              onPress={onAction}
            >
              <Text style={[s.small, { color: C.surface }]}>{action}</Text>
            </Pressable>
          </View>
        )
      }
    />
  );
}

function Heading({ title, navigation }) {
  const { profile } = useAuth();
  const { pending: requests, lists, nudges, outgoing } = usePlans();
  const pending =
    (requests || 0) +
    lists.invited.filter((p) => !p.maybeBy?.includes(profile.uid)).length +
    (nudges || []).filter((n) => !n.read).length +
    (outgoing || []).filter((n) => n.response && !n.seen).length;
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.row, s.heading, { paddingTop: insets.top + 12 }]}>
      <Pressable
        onPress={() => navigation.navigate("Profile")}
        accessibilityRole="button"
        accessibilityLabel="Open profile"
      >
        <Image source={mascot} style={s.logo} />
      </Pressable>
      <View style={s.flex}>
        <Text style={s.distance} numberOfLines={1}>
          Hey, {profile.username}
        </Text>
        <Text style={s.title}>{title}</Text>
      </View>
      <Pressable
        onPress={() => navigation.navigate("FriendRequests")}
        style={s.bell}
        accessibilityRole="button"
        accessibilityLabel={"Inbox " + (pending ?? "")}
      >
        <Bell size={21} color={C.ink} />
        {!!pending && (
          <View style={s.badge}>
            <Text style={[s.small, { color: C.surface }]}>{pending}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

export function MyPlansScreen({ navigation }) {
  const { lists } = usePlans();
  const { unread } = useChatPreviews();
  const { user } = useAuth();
  const [tab, setTab] = useState("Upcoming");
  const rows = {
    Upcoming: lists.upcoming,
    ...((unread.length || tab === "Unread") && { Unread: unread }),
    Invited: lists.invited.filter((p) => !p.maybeBy?.includes(user.uid)),
    Maybe: lists.maybe,
    Hosting: lists.upcoming.filter((p) => p.hostId === user.uid),
    Joined: lists.upcoming.filter((p) => p.hostId !== user.uid),
    Drafts: lists.drafts,
    Past: lists.past,
  };
  return (
    <View style={s.root}>
      <Heading title="My plans" navigation={navigation} />
      <Feed
        tab={tab}
        navigation={navigation}
        data={rows[tab]}
        action={tab === "Unread" ? "View upcoming" : "Create a plan"}
        onAction={() =>
          tab === "Unread"
            ? setTab("Upcoming")
            : navigation.navigate("CreatePlan")
        }
        empty={
          {
            Upcoming: "No upcoming plans",
            Unread: "You’re caught up on upcoming chats",
            Invited: "No new invitations",
            Maybe: "No plans marked Maybe",
            Hosting: "You’re not hosting any upcoming plans",
            Joined: "You haven’t joined any upcoming plans",
            Drafts: "No saved drafts",
            Past: "No past plans",
          }[tab]
        }
        header={
          <Options choices={Object.keys(rows)} value={tab} onChange={setTab} />
        }
      />
    </View>
  );
}

export default function HomeScreen({ navigation }) {
  const { lists, friends, now, statuses } = usePlans();
  const pendingUid = useAuth().user.uid;
  const { coords: position, control: locationControl } = useLocationAccess();
  const [tab, setTab] = useState("Friends");
  const [day, setDay] = useState("Any day");
  const [sort, setSort] = useState("Soonest");
  const [vibe, setVibe] = useState("All vibes");
  const [kind, setKind] = useState("All");
  const [radius, setRadius] = useState("Anywhere");
  const [sheet, setSheet] = useState(false);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 22 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 55) setTab(g.dx < 0 ? "Explore" : "Friends");
        },
      }),
    [],
  );
  const next = lists.upcoming[0];
  const explore = tab === "Explore";

  function clear() {
    setVibe("All vibes");
    setSort("Soonest");
    setRadius("Anywhere");
    setKind("All");
    setDay("Any day");
  }
  const filtered =
    kind !== "All" ||
    vibe !== "All vibes" ||
    day !== "Any day" ||
    (explore && kind !== "Online" && radius !== "Anywhere");
  const data = (explore ? lists.explore : lists.friends)
    .map((p) => ({ ...p, km: distanceKm(position, p.locationCoord) }))
    .filter(
      (p) =>
        (kind === "All" ||
          (kind === "Online" ? p.mode === "online" : p.mode !== "online")) &&
        matchesDay(p.date, day, now) &&
        (vibe === "All vibes" || p.vibes?.includes(vibe)) &&
        (!explore ||
          kind === "Online" ||
          radius === "Anywhere" ||
          (p.km != null && p.km <= parseInt(radius, 10))),
    );
  if (sort === "Popular") data.sort((a, b) => (b.forks ?? 0) - (a.forks ?? 0));
  if (sort === "A–Z") data.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "Latest") data.reverse();
  const add = !explore && !friends.length;
  const countKnown = statuses[tab] === "ready";

  return (
    <View style={s.root} {...swipe.panHandlers}>
      <Heading title="What's the plan?" navigation={navigation} />
      <Feed
        tab={tab}
        navigation={navigation}
        data={data}
        onVibe={setVibe}
        empty={
          filtered
            ? "No matching plans"
            : add
              ? "Where’s your geng?"
              : "No upcoming plans"
        }
        action={
          filtered ? "Clear filters" : add ? "Find friends" : "Create a plan"
        }
        onAction={
          filtered
            ? clear
            : () => navigation.navigate(add ? "AddFriend" : "CreatePlan")
        }
        header={
          <>
            {lists.invited.some((p) => !p.maybeBy?.includes(pendingUid)) && (
              <Pressable
                style={[s.pill, s.row, { backgroundColor: C.sun }]}
                onPress={() => navigation.navigate("FriendRequests")}
              >
                <Bell size={17} color={C.ink} />
                <Text style={[s.small, s.flex]}>
                  New plan invitations · View inbox
                </Text>
                <ChevronRight size={17} color={C.ink} />
              </Pressable>
            )}
            {next && (
              <Pressable
                style={[s.row, s.next]}
                onPress={() =>
                  navigation.navigate("PlanDetail", { planId: next.id })
                }
              >
                <View style={s.flex}>
                  <Text style={s.kicker}>YOUR NEXT LEPAK</Text>
                  <Text
                    style={[s.title, { color: C.surface, fontSize: 18 }]}
                    numberOfLines={1}
                  >
                    {next.title}
                  </Text>
                  <Text
                    style={[s.body, { color: C.surfaceWarm }]}
                    numberOfLines={2}
                  >
                    {dateLabel(next.date)} · {next.location}
                  </Text>
                </View>
                <Text style={[s.small, s.time]}>
                  {countdown(next.date, now)}
                </Text>
              </Pressable>
            )}
            <View style={s.row}>
              <View style={s.flex}>
                <Options
                  choices={["Friends", "Explore"]}
                  value={tab}
                  onChange={setTab}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={filtered ? "Filters applied" : "Filters"}
                style={[s.pill, s.row]}
                onPress={() => setSheet(true)}
              >
                <SlidersHorizontal size={16} color={C.ink} />
                <Text style={s.small}>Filters{filtered ? " •" : ""}</Text>
              </Pressable>
            </View>
            <View style={s.wrap}>
              {["Today", "Weekend"].map((label) => (
                <Pressable
                  key={label}
                  accessibilityRole="button"
                  accessibilityState={{ selected: day === label }}
                  style={Touch.action}
                  onPress={() => setDay(day === label ? "Any day" : label)}
                >
                  <Text style={[s.quick, day === label && s.quickActive]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
              {filtered && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear filters"
                  style={Touch.action}
                  onPress={clear}
                >
                  <Text style={s.quick}>Clear ×</Text>
                </Pressable>
              )}
            </View>
          </>
        }
      />
      {sheet && (
        <AppSheet
          title="Filters"
          onClose={() => setSheet(false)}
          footer={
            <View style={s.row}>
              <AppButton label="Reset" variant="secondary" onPress={clear} />
              <AppButton
                label={
                  countKnown ? `Show plans (${data.length})` : "Show plans"
                }
                style={s.flex}
                onPress={() => setSheet(false)}
              />
            </View>
          }
        >
          <Text style={s.small}>Where</Text>
          <Options
            choices={["All", "In person", "Online"]}
            value={kind}
            onChange={setKind}
          />
          <Text style={s.small}>Sort by</Text>
          <Options
            choices={["Soonest", "Latest", "Popular", "A–Z"]}
            value={sort}
            onChange={setSort}
          />
          {explore && kind !== "Online" && (
            <>
              <Text style={s.small}>Distance</Text>
              {locationControl}
              {position && (
                <Options
                  choices={["5 km", "20 km", "50 km", "Anywhere"]}
                  value={radius}
                  onChange={setRadius}
                />
              )}
            </>
          )}
          <Text style={s.small}>Vibe</Text>
          <Options
            choices={["All vibes", ...VIBES]}
            value={vibe}
            onChange={setVibe}
          />
        </AppSheet>
      )}
    </View>
  );
}

const border = { borderWidth: 2, borderColor: C.ink, borderRadius: 12 };
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
  },
  stack: { gap: 10 },
  feed: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 32, gap: 18 },
  heading: { paddingHorizontal: 18, paddingBottom: 10, gap: 12 },
  logo: { ...border, width: 48, height: 48 },
  title: { fontFamily: Families.display, fontSize: 21, color: C.ink },
  small: { fontFamily: Families.bold, fontSize: 13, color: C.ink },
  body: { fontFamily: Families.medium, fontSize: 13, color: C.ink },
  distance: { fontFamily: Families.bold, fontSize: 12, color: C.primaryDark },
  bell: {
    ...border,
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surface,
  },
  badge: {
    position: "absolute",
    right: -7,
    top: -7,
    minWidth: 22,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: C.errorText,
    alignItems: "center",
  },
  next: {
    ...border,
    ...Brutalist.btnShadow,
    backgroundColor: C.primaryDark,
    padding: 16,
    marginBottom: 8,
  },
  kicker: {
    fontFamily: Families.bold,
    fontSize: 11,
    letterSpacing: 1,
    color: C.sun,
    marginBottom: 5,
  },
  time: { backgroundColor: C.sun, padding: 8, borderRadius: 8 },
  pill: {
    ...Touch.action,
    justifyContent: "center",
    ...border,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
    backgroundColor: C.surface,
  },
  selected: { backgroundColor: C.sun, ...Brutalist.btnShadow },
  quick: {
    fontFamily: Families.bold,
    fontSize: 13,
    color: C.primaryDark,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  quickActive: {
    backgroundColor: C.primaryDark,
    color: C.surface,
    borderRadius: 8,
  },
  card: {
    ...border,
    ...Brutalist.cardShadow,
    padding: 16,
    backgroundColor: C.surface,
    gap: 14,
  },
  footer: {
    flexWrap: "wrap",
    borderTopWidth: 1,
    borderColor: C.sand,
    paddingTop: 12,
  },
  action: {
    ...border,
    maxWidth: "100%",
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: C.primary,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: "center",
  },
  empty: { alignItems: "center", gap: 16, paddingVertical: 32 },
});
