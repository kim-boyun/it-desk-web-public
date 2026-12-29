"use client";

import { useState } from "react";
import { format, parse, isValid } from "date-fns";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { RiCalendarLine } from "@remixicon/react";

type DatePickerProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};

const DATE_FORMAT = "yyyy-MM-dd";

export default function DatePicker({
  value,
  onChange,
  placeholder = "날짜 선택",
  disabled,
  className,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = value ? parse(value, DATE_FORMAT, new Date()) : undefined;
  const isSelectedValid = selected && isValid(selected);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        render={
          <Button
            type="button"
            variant="outline"
            className={cn(
              "w-full justify-start gap-2 border px-3 h-10 rounded-lg bg-card font-normal",
              !isSelectedValid && "text-muted-foreground",
              className
            )}
          />
        }
      >
        <RiCalendarLine className="w-4 h-4 shrink-0" />
        {isSelectedValid ? format(selected, DATE_FORMAT) : placeholder}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar
          mode="single"
          required
          selected={isSelectedValid ? selected : undefined}
          defaultMonth={isSelectedValid ? selected : undefined}
          onSelect={(date) => {
            onChange(format(date, DATE_FORMAT));
            setOpen(false);
          }}
        />
        {isSelectedValid && (
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              지우기
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
