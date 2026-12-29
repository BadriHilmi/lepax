import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react-native";
import {
  C,
  Families,
  Spacing,
  Typography,
  BorderRadius,
  Brutalist,
} from "../../constants/theme";
import {
  adjustClock,
  allowedDay,
  dayStart,
  initialSelection,
  calendarRows,
  hasVisibleDay,
  monthStart,
  pickerError,
  setClock,
} from "../../utils/picker";
import { FieldError } from "../FormField";
import AppButton from "./AppButton";
import AppSheet from "./AppSheet";

const pad = (n) => String(n).padStart(2, "0");
const hours = Array.from({ length: 12 }, (_, i) => i + 1);
const minutes = hours.map((h) => (h - 1) * 5);

function Choice({
  label,
  text,
  selected,
  onPress,
  disabled,
  icon: Icon,
  style,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.cell,
        style,
        selected && s.selected,
        disabled && s.disabled,
        pressed && s.pressed,
      ]}
    >
      {Icon ? (
        <Icon color={C.ink} size={20} />
      ) : (
        <Text style={s.number}>{text}</Text>
      )}
    </Pressable>
  );
}

function Calendar({ value, onChange, min, max, month, setMonth }) {
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 7 * 48 + Spacing.md * 2 || fontScale > 1.6;
  const columns = compact ? (width < 320 || fontScale > 1.6 ? 3 : 4) : 7;
  const rows = calendarRows(month, columns);
  const today = dayStart(new Date());
  const selected = dayStart(value);
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (
    <View>
      <View style={s.row}>
        <Choice
          label="Previous month"
          icon={ChevronLeft}
          disabled={!!min && month <= monthStart(min)}
          onPress={() => setMonth(monthStart(month, -1))}
        />
        <Text accessibilityLiveRegion="polite" style={[s.heading, s.flex]}>
          {month.toLocaleDateString([], { month: "long", year: "numeric" })}
        </Text>
        <Choice
          label="Next month"
          icon={ChevronRight}
          disabled={!!max && month >= monthStart(max)}
          onPress={() => setMonth(monthStart(month, 1))}
        />
      </View>
      {!compact && (
        <View style={s.week}>
          {weekdays.map((day) => (
            <Text key={day} style={[s.column, s.small]}>
              {day}
            </Text>
          ))}
        </View>
      )}
      {rows.map((week, row) => (
        <View key={row} style={s.week}>
          {week.map((day, col) => {
            if (!day) return <View key={col} style={s.column} />;
            const isToday = +day === +today;
            return (
              <View key={col} style={s.column}>
                <Choice
                  label={
                    (isToday ? "Today, " : "") +
                    day.toLocaleDateString([], {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                  }
                  text={
                    (compact ? weekdays[day.getDay()] + " " : "") +
                    day.getDate()
                  }
                  selected={+day === +selected}
                  disabled={!allowedDay(day, min, max)}
                  style={[s.day, isToday && s.today]}
                  onPress={() =>
                    onChange(
                      setClock(
                        day,
                        value.getHours(),
                        value.getMinutes(),
                        value.getHours() >= 12,
                      ),
                    )
                  }
                />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Clock({ value, onChange }) {
  const [part, setPart] = useState("hour");
  const hour = value.getHours() % 12 || 12;
  const minute = value.getMinutes();
  const pm = value.getHours() >= 12;
  const byHour = part === "hour";
  const choices = byHour ? hours : minutes;
  function pick(number) {
    if (byHour) {
      onChange(setClock(value, number, minute, pm));
      setPart("minute");
    } else onChange(setClock(value, hour, number, pm));
  }
  return (
    <>
      <View style={s.row}>
        <Choice
          label={"Hour, " + hour}
          style={[s.box, s.flex]}
          selected={byHour}
          text={pad(hour)}
          onPress={() => setPart("hour")}
        />
        <Text style={s.heading}>:</Text>
        <Choice
          label={"Minutes, " + minute}
          style={[s.box, s.flex]}
          selected={!byHour}
          text={pad(minute)}
          onPress={() => setPart("minute")}
        />
        {["AM", "PM"].map((period, i) => (
          <Choice
            key={period}
            label={period}
            text={period}
            style={[s.box, s.flex]}
            selected={pm === !!i}
            onPress={() => onChange(setClock(value, hour, minute, !!i))}
          />
        ))}
      </View>
      <View style={s.grid}>
        <Text accessibilityLiveRegion="polite" style={s.small}>
          {byHour ? "Select hour" : "Select minutes"}
        </Text>
        {[0, 4, 8].map((start) => (
          <View style={s.row} key={start}>
            {choices.slice(start, start + 4).map((number) => (
              <Choice
                key={number}
                style={[s.flex, s.box]}
                text={pad(number)}
                label={number + (byHour ? " hours" : " minutes")}
                selected={number === (byHour ? hour : minute)}
                onPress={() => pick(number)}
              />
            ))}
          </View>
        ))}
        <View style={s.row}>
          <Choice
            icon={Minus}
            style={s.box}
            label={byHour ? "Previous hour" : "Previous minute"}
            onPress={() => onChange(adjustClock(value, -(byHour ? 60 : 1)))}
          />
          <Text style={[s.flex, s.small]}>
            {byHour ? "Adjust hour" : "Adjust minute"}
          </Text>
          <Choice
            icon={Plus}
            style={s.box}
            label={byHour ? "Next hour" : "Next minute"}
            onPress={() => onChange(adjustClock(value, byHour ? 60 : 1))}
          />
        </View>
      </View>
    </>
  );
}

export default function DateTimeSheet(props) {
  const {
    mode,
    date,
    minimumDate,
    maximumDate,
    futureOnly,
    onConfirm,
    onCancel,
  } = props;
  const [clock, setClockPage] = useState(mode === "time");
  const min = futureOnly
    ? new Date(Math.max(Date.now() + 1, minimumDate?.getTime() || 0))
    : minimumDate;
  const [draft, setDraft] = useState(() =>
    initialSelection(date, min, maximumDate),
  );
  const [month, setMonth] = useState(() => monthStart(draft));
  const needsDay = !clock && !hasVisibleDay(draft, month);
  const [expired, setExpired] = useState("");
  const combined = mode === "datetime";
  const next = combined && !clock;
  const error = next ? "" : expired || pickerError(draft, props);
  function confirm() {
    if (needsDay) return;
    if (next) {
      setClockPage(true);
      return;
    }
    // A minute can elapse while the sheet is open.
    const message = pickerError(draft, props);
    if (message) {
      setExpired(message);
      return;
    }
    onConfirm(draft);
  }
  function change(value) {
    setExpired("");
    setDraft(value);
  }
  return (
    <AppSheet
      title={clock ? "Choose time" : "Choose date"}
      page={clock ? "time" : "date"}
      onClose={onCancel}
      footer={
        <>
          <FieldError message={error} />
          <View style={s.row}>
            <AppButton
              label={clock && combined ? "Back" : "Cancel"}
              variant="secondary"
              style={s.flex}
              onPress={clock && combined ? () => setClockPage(false) : onCancel}
            />
            <AppButton
              label={
                needsDay
                  ? "Pick a day"
                  : next
                    ? "Choose time"
                    : clock
                      ? "Set time"
                      : "Set date"
              }
              style={{ flex: 1.5 }}
              onPress={confirm}
              disabled={needsDay || !!error}
            />
          </View>
        </>
      }
    >
      {clock && combined && (
        <Text style={s.small}>
          {draft.toLocaleDateString([], {
            weekday: "long",
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </Text>
      )}
      {clock ? (
        <Clock value={draft} onChange={change} />
      ) : (
        <Calendar
          month={month}
          setMonth={setMonth}
          value={draft}
          min={min}
          max={maximumDate}
          onChange={change}
        />
      )}
    </AppSheet>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  grid: { gap: Spacing.sm },
  week: { flexDirection: "row" },
  // Put borders and minimum touch sizes inside equal-width slots.
  column: { flex: 1, minWidth: 0 },
  day: { flexGrow: 1 },
  cell: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: BorderRadius.lg,
  },
  box: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  today: { borderColor: C.primary, borderWidth: Brutalist.borderWidth },
  selected: {
    backgroundColor: C.sun,
    borderWidth: Brutalist.borderWidth,
    borderColor: C.ink,
  },
  disabled: { opacity: 0.35 },
  pressed: { backgroundColor: C.sand },
  number: {
    fontFamily: Families.bold,
    fontSize: Typography.xl,
    color: C.ink,
    textAlign: "center",
  },
  heading: {
    fontFamily: Families.display,
    fontSize: Typography.xxl,
    color: C.ink,
    textAlign: "center",
  },
  small: {
    fontFamily: Families.semibold,
    fontSize: Typography.md,
    color: C.primaryDark,
    textAlign: "center",
    paddingVertical: Spacing.xs,
  },
});
