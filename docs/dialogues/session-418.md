# 对话 418 · R575

用户截图：答题页右栏课程视图右下角多出一个助教头像，外框那个在更右下。问下来是「答题模式下留一个智能助手就行」。

查下来 iframe 的地址是 `#/course?no=12&embed=1`——参数在 hash 里，而判断 embed 的函数只看 `location.search`，恒为 false，于是 iframe 里照样挂了助教；换档位时重写 hash 还会把 `embed=1` 一起丢掉。改成两处都读 hash 参数，重写时保留，并在 dev 上验了 `#/course?no=12&preset=b&embed=1` 里 dock 数为 0。
