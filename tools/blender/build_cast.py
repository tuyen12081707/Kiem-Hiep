"""Gắn bộ xương của game vào dàn nhân vật tải thêm ngày 26/12/2026. Dùng chung phần xuất tệp với build_ready.py.
Chạy: blender -b --factory-startup -P build_cast.py -- <thư mục mẫu> <thư mục ra> [tên...]   (thêm biến XEM=<thư mục> để chụp ảnh phân vùng)
Trục Blender: nhìn về -Y, tay phải ở -X, Z hướng lên. Khớp đo trên ảnh chiếu thẳng, x tính từ tâm người (cx); ghi cho bên trái (+X), bên phải soi gương trừ khi có mục right.
Vùng là hàm của m (x, y, z, X = x về phía tay đang xét, màu r g b, lum, sat): drop cắt bỏ, hair tóc, cape áo choàng, props vật cứng theo một khớp."""
import bpy, bmesh, sys, os, math, numpy as np
from types import SimpleNamespace
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_ready import V, J, JOINTS, smooth, load, texel, verts, edges, weld, flood, finish

def along(m, pts):
    """Khoảng cách từ mỗi đỉnh tới một đường gấp khúc."""
    v, r = np.stack([m.x, m.y, m.z], 1), np.full(len(m.x), 9.)
    for a, b in zip(pts[:-1], pts[1:]):
        a, b = V(*a), V(*b); d = b - a; t = np.clip((v - a) @ d / (d @ d), 0, 1); r = np.minimum(r, np.linalg.norm(v - a - t[:, None] * d, axis=1))
    return r
pink = lambda m: m.r > m.g + .05
flesh = lambda m: (m.r > m.b + .08) & (m.r > .40)
green = lambda m: m.g > m.r + .03

SPEC = {
    'ready_coat': dict(cx=0, tall=1.82, crown=.90, sh=(.175, -.05, .555), el=(.345, -.01, .40), ha=(.25, -.12, .24), tip=(.16, -.24, .235), right=dict(sh=(.175, -.05, .555), el=(.345, -.01, .40), ha=(.25, -.11, .245), tip=(.19, -.135, .19)),
        th=(.10, -.07, .0), kn=(.15, -.07, -.42), ft=(.185, -.04, -.84), hips=(0, -.08, .08), spine=(0, -.08, .20), chest=(0, -.07, .40), head=(0, -.05, .665), headC=(0, -.10, .78), clasp=(0, .0, .93),
        arm=[(.50, .19), (.4, .205), (.33, .20), (.28, .19), (.14, .20)], reach=lambda m: flesh(m) & (m.X > .10) & (m.z > .15) & (m.z < .30) & (m.y < -.10), zmin=.15, hem=-.57, lr=.085, legs=lambda m: (m.lum < .2) & (m.z < .0) & (np.abs(m.x) < .25), waist=(.18, .13, .10, .225),
        drop=lambda m: (m.x > .075) & (m.x < .215) & (m.z > .115) & (m.z < .345) & (m.y < -.175) & (m.sat < .11) & (m.lum > .18), hair=lambda m: (m.lum < .30) & (m.z > .04) & (m.y > .05)),
    'ready_samurai': dict(cx=.15, tall=1.82, crown=.90, sh=(.20, .03, .56), el=(.345, .045, .32), ha=(.435, .0, .06), tip=(.425, -.04, -.10), th=(.11, .0, .0), kn=(.225, -.01, -.46), ft=(.27, .05, -.83),
        hips=(0, .0, .06), spine=(0, .0, .18), chest=(0, .0, .36), head=(0, .02, .66), headC=(0, -.02, .78), clasp=(0, .04, .93), arm=[(.45, .20), (.35, .205), (.25, .25), (.1, .29), (0, .33), (-.15, .345)], hem=-.27, waist=(.21, .20, .15, .15), knee=1,
        drop=lambda m: (along(m, [(-.20, -.165, .06), (-.40, -.21, -.10), (-.60, -.25, -.24), (-.88, -.30, -.41)]) < .045) & (m.x < -.17) & (m.y < -.125),
        props=[('hips', lambda m: along(m, [(.22, .10, .12), (.35, .17, -.03), (.46, .24, -.17), (.55, .255, -.32)]) < .04), ('spine', lambda m: along(m, [(-.095, -.27, .35), (.11, -.20, .20)]) < .04)]),
    'ready_boxer': dict(cx=.03, tall=1.50, crown=.90, sh=(.155, .05, .455), el=(.24, -.20, .43), ha=(.24, -.46, .46), tip=(.205, -.64, .49), right=dict(sh=(.175, .06, .45), el=(.30, .12, .25), ha=(.25, -.04, .32), tip=(.20, -.125, .38)),
        th=(.11, .05, -.04), kn=(.19, -.28, -.42), ft=(.325, -.28, -.84), legR=dict(th=(.11, .08, -.04), kn=(.30, .26, -.42), ft=(.295, .53, -.83)), hips=(0, .06, .04), spine=(0, .06, .14), chest=(0, .06, .28), head=(-.01, .03, .55), headC=(-.01, .0, .72),
        arm=[(.50, .16), (.30, .17), (.13, .17)], armL=[(.55, .13), (.40, .15), (.32, .17), (.29, .19)], reach=lambda m: ((m.y < -.14) & (m.z > .27) & (m.z < .56) & (m.x > .05)) | (flesh(m) & (m.X > .13) & (m.z < .45) & (m.z > .25)), zmin=.13, zminL=.28, hem=-.14, waist=(.165, .165, .165, .06), knee=1, split=.06),
    'ready_wizard': dict(cx=0, tall=1.68, crown=.90, sh=(.17, .07, .50), el=(.31, .02, .26), ha=(.375, -.17, .285), tip=(.40, -.27, .33), right=dict(sh=(.17, .07, .50), el=(.30, .04, .24), ha=(.405, -.01, .03), tip=(.435, -.035, -.085)),
        th=(.08, .07, .0), kn=(.12, .08, -.42), ft=(.17, .10, -.82), hips=(0, .05, .08), spine=(0, .05, .19), chest=(0, .05, .36), head=(0, .06, .605), headC=(0, .05, .74), arm=[(.40, .20), (.3, .175), (.2, .195), (.1, .245), (0, .275), (-.12, .33)], hem=-.725, lr=.085, waist=(.165, .15, .13, .155), sleeve=1,
        props=[('haR', lambda m: along(m, [(-.44, -.045, -.085), (-.62, -.095, -.24)]) < .03), ('haL', lambda m: (m.x > .18) & (m.z > .25) & (m.y < -.03) & ((m.r > m.g * 1.12) | (m.z > .42)) & ((m.x > .27) | (m.y < -.10) | (m.z > .43)))]),
    'ready_hanbok': dict(cx=0, tall=1.78, crown=.84, sh=(.185, .04, .50), el=(.255, .025, .24), ha=(.285, -.01, -.02), tip=(.285, -.035, -.15), th=(.08, .04, .0), kn=(.10, .05, -.42), ft=(.135, .07, -.84),
        hips=(0, .02, .06), spine=(0, .02, .17), chest=(0, .02, .34), head=(0, .01, .605), headC=(0, -.02, .72), arm=[(.46, .178), (.3, .178), (.2, .185), (.1, .20), (0, .212), (-.06, .225), (-.2, .25)], hem=-.685, waist=(.19, .17, .13, .18), sleeved=lambda m: (m.lum > .30) | flesh(m) | (m.z > .36),
        drop=lambda m: (np.abs(m.x) < .03) & (m.y < -.105) & (m.z > .48) & (m.z < .585) & (m.lum < .2)),
    'ready_hanfu': dict(cx=0, tall=1.70, crown=.905, sh=(.16, -.04, .54), el=(.315, -.045, .355), ha=(.50, -.165, .205), tip=(.57, -.24, .12), th=(.08, -.05, .05), kn=(.09, -.06, -.42), ft=(.10, -.05, -.87),
        hips=(0, -.06, .12), spine=(0, -.06, .24), chest=(0, -.06, .40), head=(0, -.05, .645), headC=(0, -.08, .78), clasp=(0, .03, .925), arm=[(.42, .17), (.36, .165), (.25, .185), (.1, .197), (0, .208), (-.15, .23), (-.3, .258), (-.47, .30)], hem=-9, waist=(.14, .14, .09, .28), sleeve=1),
    'ready_musha': dict(cx=-.08, tall=1.66, crown=.90, sh=(.15, -.02, .50), el=(.27, -.03, .29), ha=(.19, -.20, .225), tip=(.115, -.265, .205), right=dict(sh=(.15, -.02, .50), el=(.22, -.0, .27), ha=(.285, -.03, .05), tip=(.29, -.045, -.08)),
        th=(.10, -.06, .0), kn=(.15, -.05, -.42), ft=(.20, -.01, -.83), hips=(0, -.06, .07), spine=(0, -.06, .18), chest=(0, -.06, .34), head=(0, -.05, .59), headC=(0, -.09, .74), clasp=(0, -.02, .93), arm=[(.42, .155), (.3, .16), (.2, .185), (.1, .205), (0, .225), (-.12, .24)],
        reach=lambda m: (m.x > .08) & (m.z > .15) & (m.z < .31) & (m.y < -.185), hem=-.11, waist=(.17, .13, .11, .15), sleeve=1, knee=1,
        drop=lambda m: (along(m, [(-.045, -.30, .375), (.075, -.262, .245)]) < .034) & (m.lum < .22), hair=lambda m: (m.r > m.b + .02) & (m.r < .42) & (m.r < m.g * 2.1) & (m.lum < .33) & (((m.y > .035) & (m.z > .1)) | ((np.abs(m.x) > .13) & (m.z > .2) & (m.y > -.02))),
        props=[('hips', lambda m: along(m, [(.20, -.12, .10), (.30, -.06, .02), (.40, .04, -.12), (.51, .16, -.35)]) < .036)]),
    'ready_fox': dict(cx=-.10, tall=1.56, crown=.80, sh=(.135, -.20, .37), el=(.305, -.205, .22), ha=(.44, -.225, .075), tip=(.535, -.235, -.01), th=(.07, -.21, .0), kn=(.07, -.21, -.42), ft=(.08, -.18, -.82),
        hips=(0, -.21, .08), spine=(0, -.21, .17), chest=(0, -.21, .28), head=(0, -.20, .455), headC=(0, -.22, .62), arm=[(.30, .135), (.25, .165), (.15, .178), (0, .198), (-.15, .203), (-.26, .21)], hem=-.715, waist=(.165, .17, .12, .16), sleeve=1,
        props=[('hips', lambda m: ((m.y > -.057) | ((m.y > -.10) & (m.z > .05))) & (m.z < .27) & (m.z > -.5))]),
    'ready_dragon': dict(cx=-.075, tall=1.58, crown=.75, sh=(.145, -.25, .385), el=(.235, -.26, .17), ha=(.317, -.28, .0), tip=(.35, -.295, -.12), th=(.075, -.27, -.02), kn=(.105, -.265, -.42), ft=(.12, -.23, -.83),
        hips=(0, -.27, .05), spine=(0, -.27, .14), chest=(0, -.26, .26), head=(0, -.26, .445), headC=(0, -.27, .58), arm=[(.32, .13), (.2, .145), (.1, .17), (0, .20), (-.06, .22), (-.17, .24)], hem=-.15, waist=(.135, .13, .10, .10), knee=1,
        hair=lambda m: green(m) & (m.z > np.maximum(-.08, .10 - .9 * (m.y + .17))), props=[('chest', lambda m: (np.abs(m.x) > .155) & (m.y > -.10) & (m.z > .275) & (m.z < .51)), ('hips', lambda m: ((m.y > -.105) | (green(m) & (m.y > -.19)) | (np.abs(m.x) > .21)) & (m.z <= np.maximum(-.08, .10 - .9 * (m.y + .17))) & (m.z > -.66))]),
    'ready_healer': dict(cx=.005, tall=1.64, crown=.785, sh=(.16, .04, .42), el=(.245, .035, .21), ha=(.31, .02, .0), tip=(.345, .0, -.11), right=dict(sh=(.16, .04, .42), el=(.21, -.03, .26), ha=(.29, -.24, .355), tip=(.32, -.36, .355)),
        th=(.08, .04, -.02), kn=(.12, .05, -.42), ft=(.17, .07, -.84), hips=(0, .03, .08), spine=(0, .03, .17), chest=(0, .03, .30), head=(0, .03, .505), headC=(0, .02, .62), arm=[(.36, .16), (.3, .17), (.2, .19), (.1, .22), (0, .24), (-.06, .255), (-.16, .30)],
        reach=lambda m: (m.x < -.12) & (m.y < -.10) & (m.z > .17), hem=-.69, lr=.08, waist=(.11, .14, .13, .19), cape=lambda m: (m.y > .075) & (m.z < .345),
        hair=lambda m: pink(m) & (((m.y > .10) & (m.z < .50) & (m.z > -.10)) | ((m.y < -.02) & (m.z > .24) & (np.abs(m.x) < .17) & (m.z < .5))), props=[('haR', lambda m: ((along(m, [(-.32, -.32, -.95), (-.32, -.325, .40), (-.32, -.335, .70)]) < .035) | ((m.z > .62) & (m.x < -.17) & (m.y < -.22))) & (m.y < -.22))]),
    'ready_kimono': dict(cx=.06, tall=1.62, crown=.90, sh=(.155, .03, .51), el=(.295, .02, .27), ha=(.385, .0, .045), tip=(.46, -.02, -.085), right=dict(sh=(.155, .03, .51), el=(.25, .04, .24), ha=(.365, -.075, .345), tip=(.44, -.115, .45)),
        th=(.07, .03, .0), kn=(.07, .03, -.42), ft=(.07, .04, -.83), hips=(0, .02, .10), spine=(0, .02, .21), chest=(0, .02, .36), head=(0, .02, .615), headC=(0, .0, .76), clasp=(0, .0, .95), arm=[(.36, .15), (.2, .158), (.1, .165), (0, .178), (-.1, .185), (-.2, .19)], hem=-.75, waist=(.155, .15, .15, .30), sleeve=1,
        props=[('haR', lambda m: (m.x < -.135) & (m.z > .40) & (m.y < -.092))]),
    'ready_elder': dict(cx=0, tall=1.62, crown=.95, sh=(.25, .11, .36), el=(.42, .09, .12), ha=(.515, .04, -.12), tip=(.53, .02, -.28), right=dict(sh=(.25, .11, .36), el=(.40, .11, .16), ha=(.51, -.15, .215), tip=(.55, -.31, .215)),
        th=(.13, .08, -.12), kn=(.17, .09, -.48), ft=(.20, .12, -.82), hips=(0, .08, -.02), spine=(0, .08, .10), chest=(0, .09, .28), head=(0, .07, .50), headC=(0, .0, .72), arm=[(.25, .255), (.1, .268), (0, .283), (-.1, .295), (-.35, .32)], hem=-.765, split=.10, waist=(.30, .29, .25, -.09), sleeve=1,
        hair=lambda m: (m.lum > .62) & (m.sat < .12) & (m.z > -.53) & (m.z < .56), props=[('haR', lambda m: (along(m, [(-.55, -.30, -.95), (-.555, -.31, .92)]) < .075) & (m.y < -.23) & (m.x < -.46))]),
    'ready_elf': dict(cx=.025, tall=1.80, crown=.895, sh=(.16, .07, .52), el=(.238, .06, .27), ha=(.31, .02, .0), tip=(.325, .01, -.12), right=dict(sh=(.16, .07, .52), el=(.23, .05, .29), ha=(.30, -.22, .30), tip=(.327, -.33, .30)),
        th=(.07, .05, .0), kn=(.08, .05, -.42), ft=(.125, .07, -.86), hips=(0, .05, .12), spine=(0, .05, .22), chest=(0, .05, .38), head=(0, .04, .61), headC=(0, .0, .76), arm=[(.42, .15), (.3, .163), (.2, .178), (.1, .198), (0, .222), (-.15, .27)],
        reach=lambda m: (m.x < -.15) & (m.y < -.13) & (m.z > .03) & (m.z < .40), hem=-.83, lr=.07, waist=(.15, .16, .10, .25), sleeve=1, hair=lambda m: (m.lum > .28) & (m.sat < .12) & (m.z > .44) & (m.z < .64) & (np.abs(m.x) < .2),
        props=[('haR', lambda m: ((along(m, [(-.327, -.275, -.95), (-.327, -.28, .36), (-.33, -.28, .62)]) < .034) | ((m.z > .57) & (m.x < -.22))) & (m.y < -.2))]),
    'ready_sorceress': dict(cx=0, tall=1.74, crown=.87, sh=(.17, -.04, .50), el=(.31, -.10, .31), ha=(.45, -.26, .40), tip=(.525, -.33, .50), right=dict(sh=(.17, -.04, .50), el=(.275, -.06, .315), ha=(.41, -.22, .33), tip=(.45, -.34, .335)),
        th=(.07, -.07, .0), kn=(.08, .0, -.42), ft=(.08, .10, -.86), legR=dict(th=(.07, -.07, .0), kn=(.075, -.07, -.42), ft=(.07, -.07, -.86)), hips=(0, -.08, .08), spine=(0, -.08, .20), chest=(0, -.08, .36), head=(0, -.07, .61), headC=(0, -.10, .72),
        arm=[(.38, .155), (.3, .17), (.2, .195), (.1, .222), (0, .242), (-.1, .252), (-.2, .275), (-.42, .34)], hem=-.835, waist=(.13, .15, .13, .08), sleeve=1,
        props=[('haR', lambda m: ((along(m, [(-.36, -.205, -.92), (-.445, -.32, .34), (-.468, -.34, .60)]) < .034) | ((m.z > .55) & (m.x < -.36))) & (m.y < -.17))]),
    'ready_lich': dict(cx=0, tall=1.86, crown=.84, sh=(.20, .07, .46), el=(.33, .08, .17), ha=(.385, -.05, -.09), tip=(.385, -.15, -.23), right=dict(sh=(.20, .07, .46), el=(.32, .06, .17), ha=(.39, -.20, .11), tip=(.425, -.35, .095)),
        th=(.09, .06, .0), kn=(.10, .05, -.42), ft=(.11, .04, -.88), hips=(0, .05, .08), spine=(0, .05, .20), chest=(0, .05, .36), head=(0, .0, .60), headC=(0, -.03, .72), arm=[(.38, .20), (.3, .22), (.15, .235), (0, .24), (-.2, .25), (-.4, .27), (-.62, .31)],
        reach=lambda m: (m.x < -.25) & (m.y < -.14) & (m.z > -.05) & (m.z < .2), zmin=-.60, hem=-9, waist=(.17, .20, .22, .10), sleeve=1, cape=lambda m: (m.y > .20) & (m.z < .30),
        props=[('haR', lambda m: ((along(m, [(-.365, .015, -.90), (-.375, -.05, -.65), (-.385, -.125, -.40), (-.42, -.27, -.05), (-.43, -.33, .10), (-.44, -.40, .28), (-.465, -.49, .48)]) < .045) & (m.x < -.33)) | ((m.z > .30) & (m.x < -.33) & (m.y < -.30)))]),
    'ready_ghost': dict(cx=0, tall=1.72, crown=.95, sh=(.14, -.10, .53), el=(.28, -.11, .29), ha=(.42, -.14, .08), tip=(.485, -.145, -.03), th=(.08, -.12, .0), kn=(.09, -.10, -.45), ft=(.09, -.05, -.90),
        hips=(0, -.14, .10), spine=(0, -.14, .21), chest=(0, -.14, .36), head=(0, -.13, .605), headC=(0, -.17, .76), arm=[(.42, .125), (.3, .13), (.2, .15), (.1, .175), (0, .20), (-.1, .22), (-.3, .247), (-.41, .28)], hem=-9, glide=.3, waist=(.12, .14, .11, .27), sleeve=1,
        hair=lambda m: (m.lum < .22) & (m.z > -.12), props=[('hips', lambda m: (m.b > m.r + .10) & (m.lum > .2) & (m.z < -.16) & ((np.abs(m.x) < .24) | (m.z < -.42)))]),
    'ready_reaper': dict(cx=.16, mirror=1, tall=1.68, crown=.83, sh=(.12, -.08, .44), el=(.196, -.09, .21), ha=(.244, -.115, .04), tip=(.262, -.13, -.09), right=dict(sh=(.12, -.08, .44), el=(.185, -.06, .26), ha=(.28, -.21, .25), tip=(.325, -.31, .25)),
        th=(.07, -.10, .0), kn=(.13, -.08, -.42), ft=(.15, -.05, -.84), hips=(0, -.11, .10), spine=(0, -.11, .20), chest=(0, -.10, .33), head=(0, -.09, .555), headC=(0, -.12, .70), arm=[(.38, .10), (.3, .11), (.2, .125), (.1, .147), (0, .195), (-.12, .22)],
        reach=lambda m: (m.x < -.10) & (m.z > .185) & (m.z < .32) & (m.y < -.03), hem=-.25, waist=(.095, .09, .08, .27), knee=1, cape=lambda m: (m.y > -.028) & (m.z < .45), hair=lambda m: (m.b > m.r + .03) & (m.lum > .22) & (m.z > .08) & (m.z < .58),
        props=[('haR', lambda m: ((along(m, [(-.249, -.265, -.95), (-.285, -.265, -.40), (-.32, -.265, .10), (-.33, -.265, .41), (-.332, -.265, .62), (-.36, -.265, .84)]) < .036) | ((along(m, [(-.249, -.265, -.95), (-.285, -.265, -.40), (-.31, -.265, -.02)]) < .06) & (m.y < -.225)) | ((m.z > .44) & (m.x < -.365)) | ((m.z > .75) & (m.x < -.28))) & (m.y < -.2))]),
    'ready_mongol': dict(cx=.10, tall=1.76, crown=.90, sh=(.225, .05, .46), el=(.33, .045, .20), ha=(.38, -.03, -.09), tip=(.355, -.07, -.21), right=dict(sh=(.225, .05, .46), el=(.334, .05, .20), ha=(.386, .03, -.09), tip=(.375, .02, -.21)),
        th=(.11, .04, -.08), kn=(.165, .04, -.47), ft=(.215, .06, -.77), hips=(0, .02, .02), spine=(0, .02, .13), chest=(0, .03, .28), head=(0, .03, .555), headC=(0, -.01, .68), arm=[(.38, .22), (.2, .225), (.1, .245), (0, .268), (-.1, .285), (-.24, .30)], hem=-.585, waist=(.22, .18, .17, .04),
        drop=lambda m: (m.z < -.857) | ((along(m, [(-.85, -.21, .15), (-.72, -.28, .19), (-.65, -.28, .12), (-.55, -.28, -.05), (-.43, -.29, -.18), (-.30, -.30, -.25), (-.10, -.32, -.29), (.10, -.33, -.28), (.30, -.345, -.22), (.45, -.35, -.19), (.54, -.36, -.24), (.60, -.36, -.32)]) < .085) & (m.y < -.20)) | ((along(m, [(-.66, -.28, .17), (.42, -.36, -.19)]) < .03) & (m.y < -.20)),
        props=[('hips', lambda m: (along(m, [(.17, -.25, .15), (.28, -.08, .0), (.36, .10, -.18), (.44, .32, -.33)]) < .058) & ~flesh(m))]),
    'ready_demon': dict(cx=-.03, tall=1.66, crown=.905, sh=(.13, -.01, .53), el=(.295, .06, .36), ha=(.20, -.07, .265), tip=(.11, -.155, .245), right=dict(sh=(.13, -.01, .53), el=(.20, None, .30), ha=(.222, None, .055), tip=(.237, None, -.08)),
        th=(.09, -.06, .0), kn=(.09, -.06, -.42), ft=(.07, -.03, -.84), legR=dict(th=(.09, -.06, .0), kn=(.145, -.06, -.42), ft=(.20, -.04, -.84)), hips=(0, -.06, .10), spine=(0, -.06, .21), chest=(0, -.06, .36), head=(0, -.04, .61), headC=(0, -.08, .74),
        arm=[(.44, .125), (.3, .143), (.2, .172), (.1, .198), (0, .212), (-.12, .222)], armL=[(.44, .125), (.3, .138), (.19, .15)], zminL=.18, reach=lambda m: (flesh(m) | ((m.r > .2) & (m.sat > .12))) & (m.x > .05) & (m.z > .195) & (m.z < .32) & (m.y < -.02), hem=-.09, waist=(.13, .12, .10, .30), knee=1,
        hair=lambda m: (m.r > .22) & (m.r > m.g * 2) & (m.z > .12) & ((m.y > .045) | ((m.z > .45) & (m.z < .62))), props=[('hips', lambda m: (along(m, [(.20, .09, .05), (.30, .15, -.05), (.36, .20, -.20), (.33, .22, -.32), (.25, .22, -.39), (.15, .215, -.385)]) < .05) & (m.lum < .3))]),
    'ready_ronin': dict(cx=0, tall=1.78, crown=.86, sh=(.20, .03, .52), el=(.32, -.01, .27), ha=(.20, -.17, .215), tip=(.10, -.235, .215), right=dict(sh=(.20, .03, .52), el=(.32, -.0, .25), ha=(.355, -.05, .05), tip=(.36, -.07, -.10)),
        th=(.10, .02, .0), kn=(.13, .04, -.42), ft=(.18, .07, -.83), hips=(0, .02, .06), spine=(0, .02, .17), chest=(0, .02, .36), head=(0, .0, .665), headC=(0, -.02, .74), arm=[(.40, .24), (.3, .22), (.2, .235), (.1, .27), (0, .28), (-.2, .30)], zminL=.14, reach=lambda m: (m.x > .02) & (m.z > .14) & (m.z < .32) & (m.y < -.15),
        hem=-.64, waist=(.20, .20, .15, .14), cape=lambda m: (m.y > .04) & (m.z < .55), props=[('hips', lambda m: along(m, [(-.08, -.19, .48), (.08, -.17, .22), (.25, -.09, .0), (.49, .02, -.51)]) < .038)]),
}

def table(o):
    v, c = verts(o), texel(o); x, y, z = v.T; r, g, b = c.T
    return SimpleNamespace(x=x, y=y, z=z, X=np.abs(x), r=r, g=g, b=b, lum=c.mean(1), sat=c.max(1) - c.min(1))
def isles(bm):
    seen, out = set(), []
    for q in bm.verts:
        if q in seen: continue
        st, isle = [q], []; seen.add(q)
        while st:
            a = st.pop(); isle.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen: seen.add(b); st.append(b)
        out.append(isle)
    return out
def fill(bm, note, group=None):
    """Vá lỗ hở bằng màu của vải kế bên. Mép hở chạy qua hai mảng (tay và thân) thì mỗi mảng vá riêng, không nối lại chỗ vừa cắt."""
    uvl = bm.loops.layers.uv.active; g = (lambda q: 0) if group is None else (lambda q: int(group[q.index])); left = {e for e in bm.edges if e.is_boundary}; made = []
    while left:
        e = left.pop(); a, b = e.verts; ring = [a, b]
        while ring[-1] is not a:
            q = ring[-1]; opt = [k for k in q.link_edges if k in left]
            if not opt: break
            k = min(opt, key=lambda k: g(k.other_vert(q)) != g(q)); left.discard(k); ring.append(k.other_vert(q))
        if ring[-1] is a: ring.pop()
        gs = [g(q) for q in ring]; arcs = [ring]
        if len(set(gs)) > 1:
            i0 = next(i for i in range(len(ring)) if gs[i] != gs[i - 1]); ring, gs = ring[i0:] + ring[:i0], gs[i0:] + gs[:i0]; arcs = [[ring[0]]]
            for i in range(1, len(ring)): (arcs.append([ring[i]]) if gs[i] != gs[i - 1] else arcs[-1].append(ring[i]))
        for c in arcs:
            c = list(dict.fromkeys(c))
            if len(c) < 3: continue
            try: made.append(bm.faces.new(c))
            except ValueError: pass
    made = bmesh.ops.triangulate(bm, faces=made)['faces'] if made else []; own = set(made)
    for f in made:
        opt = [l[uvl].uv.copy() for q in f.verts for l in q.link_loops if l.face not in own]
        if opt:
            for l in f.loops: l[uvl].uv = opt[0]
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=made) if made else None
    print(f'  {note}: vá {len(made)} mặt, mép hở còn {sum(e.is_boundary for e in bm.edges)}')
def cut(o, bad):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); n0 = len(bm.verts); before = len(isles(bm)); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(bad)[0]], context='VERTS')
    bmesh.ops.delete(bm, geom=[q for q in bm.verts if not q.link_faces], context='VERTS'); l = sorted(isles(bm), key=len); dust = [q for i in l[:-1] if len(i) < 120 and before < 40 for q in i]; bmesh.ops.delete(bm, geom=dust, context='VERTS')
    print(f'  bỏ {int(bad.sum())}/{n0} đỉnh, vụn {len(dust)}, mảnh {before}'); fill(bm, 'cắt'); bm.to_mesh(o.data); bm.free()

def skin(o, P, sp):
    m = table(o); v = verts(o); e = edges(o); n = len(v); x, y, z = v.T; W = np.zeros((n, len(JOINTS))); none = np.zeros(n, bool)
    a = smooth(P['spine'][2] - .06, P['spine'][2] + .04, z); b = smooth(P['chest'][2] - .08, P['chest'][2] + .05, z); hz = P['head'][2]; hd = smooth(hz - .03, hz + .03, z)
    W[:, J['hips']] = 1 - a; W[:, J['spine']] = a * (1 - b); W[:, J['chest']] = b * (1 - hd); W[:, J['head']] = hd
    fixed = none.copy(); arms = none.copy(); group = np.zeros(n, int)
    props = [(j, f(m)) for j, f in sp.get('props', [])]; prop = none.copy()
    for _, q in props: prop |= q
    hair = sp['hair'](m) & ~prop if 'hair' in sp else none.copy(); cape = sp['cape'](m) & ~prop & ~hair if 'cape' in sp else none.copy()
    for s, sx in (('R', -1), ('L', 1)):
        S, E, H, T = P['sh' + s], P['el' + s], P['ha' + s], P['tip' + s]; m.X = x * sx
        zs, xs = zip(*sorted(sp.get('arm' + s, sp['arm']))); edge = np.interp(z, zs, xs); pz = max(zs)
        for k in ('el', 'ha', 'tip'):   # khớp chưa biết độ sâu: lấy giữa bề dày của tay tại đó
            q = P[k + s]
            if np.isnan(q[1]): g = (np.hypot(x - q[0], z - q[2]) < .035) & (m.X > edge) & ~hair & ~prop; q[1] = (y[g].min() + y[g].max()) / 2; print('  độ sâu', k + s, round(q[1], 3))
        low = sp.get('zmin' + s, sp.get('zmin', -9 if sp.get('sleeve') else min(H[2], T[2]) - .12)); ok = (m.X > edge) & (z > low)
        if 'reach' in sp: ok |= sp['reach'](m) & (x * sx > 0)
        if 'sleeved' in sp: ok &= sp['sleeved'](m)   # áo không tay: phần thân cùng màu không thuộc cánh tay
        ok &= ~hair & ~cape & (~prop | np.any([q for j, q in props if j == 'ha' + s] or [none], axis=0))
        arm = flood(n, e, ok, np.linalg.norm(v - (H + T) / 2, axis=1) < .09); arms |= arm; group[arm] = 1 if s == 'R' else 2
        d1 = (E - S) / np.linalg.norm(E - S); d2 = (H - E) / np.linalg.norm(H - E); L2 = np.linalg.norm(H - E); d3 = (T - H) / np.linalg.norm(T - H)
        s1 = (v - S) @ d1; mid = d1 + d2; mid /= np.linalg.norm(mid); s2 = (v - E) @ mid; s3 = (v - H) @ d3; L3 = np.linalg.norm(T - H)
        inn = smooth(-.055, .075, s1) * np.where(arm, 1, smooth(pz - .01, pz + .09, z) * (m.X > .06)) * ~hair; lw = smooth(-.045, .045, s2)
        off = np.linalg.norm(v - (H + np.clip(s3, 0, L3 * 1.3)[:, None] * d3), axis=1); hand = smooth(-.02, .02, s3) * arm * (off < .06 + .25 * L3) * (lw > .5)
        row = np.zeros((n, len(JOINTS))); fall = np.zeros(n)
        if sp.get('sleeve'):   # phần ống tay rủ dưới trục cẳng tay treo theo xương ống tay
            t = np.clip((v - E) @ d2 / L2, 0, 1); q = v - (E + t[:, None] * L2 * d2); fall = smooth(.04, .13, np.linalg.norm(q, axis=1)) * (q[:, 2] < .03) * lw * arm * (1 - hand)
        row[:, J['sh' + s]] = 1 - lw; row[:, J['el' + s]] = lw * (1 - hand) * (1 - fall); row[:, J['ha' + s]] = lw * hand; row[:, J['sl' + s]] = lw * fall * (1 - hand); row /= row.sum(1, keepdims=True)
        W = W * (1 - inn)[:, None] + row * inn[:, None]; print(f'  tay {s}: {int(arm.sum())} đỉnh, bàn tay {int((hand > .5).sum())}')
    # Chân: tà áo loang giữa hai đùi, dưới mép áo hoặc sát trục chân thì mỗi bên một chân
    top = P['thR'][2]; leg = (z < sp['hem']) & ~cape; w = sp.get('split', .085)
    if 'lr' in sp:
        for s in 'RL': leg |= (along(m, [P['th' + s], P['kn' + s], P['ft' + s]]) < sp['lr']) & (z < top - .16) & ~arms & ~cape
    if 'legs' in sp: leg |= sp['legs'](m) & ~arms & ~hair
    row = np.zeros((n, len(JOINTS))); side = np.where(leg, (x > 0) * 1., smooth(-w, w, x)); th = smooth(top + .05, top - .20, z) * sp.get('glide', 1) * np.where(cape, .75, 1); knee = sp.get('knee', .62)
    for s, k in (('R', 1 - side), ('L', side)):
        kz, fz = P['kn' + s][2], P['ft' + s][2]; kn = np.where(leg, smooth(kz + .06, kz - .06, z), knee * (smooth(kz + .06, kz - .06, z) if knee == 1 else smooth(kz + .16, kz - .20, z))); ft = np.where(leg, smooth(fz + .06, fz - .01, z), 0)
        row[:, J['th' + s]] = k * (1 - kn); row[:, J['kn' + s]] = k * kn * (1 - ft); row[:, J['ft' + s]] = k * kn * ft
    g = (th * ~arms * ~hair)[:, None]; W = W * (1 - g) + row * g; fixed |= leg & (np.abs(x) < .05); group[leg & (group == 0) & ~prop] = 20; group[(group == 20) & (x > 0)] = 21
    face = (z > hz + .035) & ~prop & ~arms & ~cape & (np.linalg.norm(v[:, :2] - P['headC'][:2], axis=1) < .42); W[face] = 0; W[face, J['head']] = 1; fixed |= face
    k = .25 + .75 * smooth(hz - .10, hz + .12, z); g = hair & ~face; W[g] = 0; W[g, J['head']] = k[g]; W[g, J['chest']] = 1 - k[g]; fixed |= g; group[g] = 3
    for i, (j, q) in enumerate(props): W[q] = 0; W[q, J[j]] = 1; fixed |= q; group[q] = (1 if j == 'haR' else 2 if j == 'haL' else 10 + i)
    # Mặt nối giữa các mảng chuyển động khác nhau là do mẫu bị dính: cắt rồi vá hai bên
    pit = max(z_ for z_, _ in sp['arm']); pg = np.zeros(n, int)
    for i, (j, q) in enumerate(props): pg[q] = i + 1
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); drop = []
    for f in bm.faces:
        i = [u.index for u in f.verts]; gs = {int(group[k]) for k in i}
        if len(gs) == 1: continue
        c = f.calc_center_median(); has = gs & {1, 2}
        if {20, 21} <= gs or (has and c.z < pit - .06) or (has and 3 in gs) or (any(pg[k] and props[pg[k] - 1][0] in ('haR', 'haL') for k in i) and not all(arms[k] or pg[k] for k in i)): drop.append(f)
    print('  tách mặt dính:', len(drop)); bmesh.ops.delete(bm, geom=drop, context='FACES_ONLY')
    for e in [e for e in bm.edges if e.is_wire]: bm.edges.remove(e)   # cạnh trơ còn lại sẽ làm trọng số loang qua chỗ cắt
    l = [i for i in isles(bm) if len(i) > 1]; print('  mảnh rời', [(len(i), tuple(round(sum(q.co[k] for q in i) / len(i), 2) for k in range(3))) for i in sorted(l, key=len)[:-1]][-8:]); own = {q for i in l if len(i) < 25 and len(l) < 40 for q in i}; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.verts[0] in own], context='FACES_ONLY'); fill(bm, 'tách', group); bm.to_mesh(o.data); bm.free(); assert len(o.data.vertices) == n
    e = edges(o); free = ~fixed
    for _ in range(5):
        acc = W.copy(); q = np.ones(n); np.add.at(acc, e[:, 0], W[e[:, 1]]); np.add.at(acc, e[:, 1], W[e[:, 0]]); np.add.at(q, e[:, 0], 1); np.add.at(q, e[:, 1], 1); W[free] = (acc / q[:, None])[free]
    return W / W.sum(1, keepdims=True)

HUE = {'hips': (.5, .5, .5), 'spine': (.7, .7, .4), 'chest': (.9, .85, .2), 'head': (1, .4, .7), 'shR': (1, .1, .1), 'elR': (1, .5, 0), 'haR': (.4, 0, 0), 'shL': (.1, .2, 1), 'elL': (0, .8, 1), 'haL': (0, 0, .4), 'thR': (.1, .7, .1), 'knR': (.5, 1, .3), 'ftR': (0, .3, 0), 'thL': (.6, .1, .8), 'knL': (.9, .6, 1), 'ftL': (.3, 0, .4), 'slR': (1, .8, .6), 'slL': (.7, .95, 1), 'body': (0, 0, 0)}
def look(name, W, out):
    """Ảnh phân vùng để soi bằng mắt: trước, sau, hai bên."""
    o = bpy.data.objects['base|whole']; o.data.color_attributes.active_color.data.foreach_set('color', np.concatenate([W @ np.array([HUE[j] for j in JOINTS]), np.ones((len(W), 1))], 1).ravel().astype(np.float32)); s = bpy.context.scene; s.render.engine = 'BLENDER_WORKBENCH'; s.display.shading.light = 'STUDIO'; s.display.shading.color_type = 'VERTEX'; s.render.resolution_x = 460; s.render.resolution_y = 520
    s.world = bpy.data.worlds.new('w'); s.world.color = (.5, .5, .5); s.view_settings.view_transform = 'Standard'; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.1
    for k, a in enumerate((0, 90, 180, 270)): r = math.radians(a); cam.location = (math.sin(r) * 10, -math.cos(r) * 10, .95); cam.rotation_euler = (math.pi / 2, 0, r); s.render.filepath = f'{out}/{name}_{k}.png'; bpy.ops.render.render(write_still=True)

def run(name, src, out):
    sp = {**SPEC[name], 'bare': 'clasp' not in SPEC[name]}   # đầu có mũ, sừng, tai hoặc trùm kín thì không cài quan
    o = load(os.path.join(src, name + '.glb')); print(name)
    if sp.get('mirror'): o.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); o.data.flip_normals()
    o.data.transform(Matrix.Translation((-sp['cx'], 0, 0))); weld(o)
    if 'drop' in sp: cut(o, sp['drop'](table(o)))
    P = {k: V(*sp[k]) for k in ('hips', 'spine', 'chest', 'head', 'headC')}; P['body'] = V(0, 0, 0)
    for s, sx in (('R', -1), ('L', 1)):
        own = {**sp, **(sp.get('right', {}) if s == 'R' else {}), **(sp.get('legR', {}) if s == 'R' else {})}
        for k in ('sh', 'el', 'ha', 'tip', 'th', 'kn', 'ft'): P[k + s] = np.array([np.nan if q is None else q for q in own[k]], float) * V(sx, 1, 1)
    W = skin(o, P, sp)
    for s in 'RL': P['sl' + s] = P['el' + s].copy()
    grip = {s: P['ha' + s] + (P['tip' + s] - P['ha' + s]) * .55 for s in 'RL'}
    finish(name, o, P, W.copy(), np.ones(len(W)), grip, sp, out, 1024, 512)
    if os.environ.get('XEM'): look(name, W, os.environ['XEM'])

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    for n in args[2:] or list(SPEC): run(n, args[0], args[1])
