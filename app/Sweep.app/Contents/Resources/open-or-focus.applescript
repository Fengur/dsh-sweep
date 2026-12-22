on run argv
	set theURL to item 1 of argv
	-- 只取正在运行的进程，避免对未安装的应用弹「在哪里」定位框
	tell application "System Events" to set procs to name of every process
	-- Chromium 系：复用已有标签
	repeat with b in {"Google Chrome", "Arc", "Microsoft Edge", "Brave Browser", "Chromium"}
		if procs contains (b as string) then
			try
				using terms from application "Google Chrome"
					tell application (b as string)
						repeat with w in windows
							set idx to 0
							repeat with t in tabs of w
								set idx to idx + 1
								if (URL of t) starts with theURL then
									set active tab index of w to idx
									set index of w to 1
									activate
									return
								end if
							end repeat
						end repeat
					end tell
				end using terms from
			end try
		end if
	end repeat
	-- Safari
	if procs contains "Safari" then
		try
			using terms from application "Safari"
				tell application "Safari"
					repeat with w in windows
						repeat with t in tabs of w
							if (URL of t) starts with theURL then
								set current tab of w to t
								set index of w to 1
								activate
								return
							end if
						end repeat
					end repeat
				end tell
			end using terms from
		end try
	end if
	-- 都没有 → 默认浏览器新开
	open location theURL
end run