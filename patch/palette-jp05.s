# GPOJ8P rev 05. The offline single-view frame calls this at 0x801A3734.
# Keystone uses bare GPR numbers. See PROTOCOL.md for the shared layout.
    b entry
arena_floor:
    lis 4, 0x805f
    ori 4, 4, 0x6000
    cmplw 3, 4
    bge set_arena
    mr 3, 4
set_arena:
    b 0x803709a8       # OSSetArenaLo, with the caller's LR intact.

entry:
    stwu 1, -0x640(1)
    mflr 0
    stw 0, 0x644(1)
    stmw 20, 0x610(1)
    bl 0x80229c50       # Original main_task.run_task call.

    lis 28, 0x805f
    ori 28, 28, 0x5000  # Snapshot.
    addi 27, 28, 0xf00  # Command slot.
    lis 31, 0x8051
    lwz 31, -0xef0(31)  # player_slot_table[0].
    cmpwi 31, 0
    beq deactivate
    lwz 30, 0xd00(31)
    cmpwi 30, 0
    beq deactivate
    mftb 25
    cmpwi 25, 0
    beq return

    lwz 20, 0(27)
    lwz 0, 16(28)
    cmpw 20, 0
    beq check_interval
    cmpwi 20, 0
    bne begin_snapshot
check_interval:
    lwz 5, 8(28)
    cmpw 5, 31
    bne begin_snapshot
    lwz 5, 4(28)
    subf 5, 5, 25
    lis 6, 0x002e
    cmplw 5, 6
    blt return

begin_snapshot:
    lwz 23, 4(28)       # Previous published clock for a first-frame check.
    lwz 22, 8(28)
    li 0, 0
    stw 0, 4(28)
    stw 0, 0x9a0(28)
    sync
    mr 3, 30
    addi 4, 1, 0x40
    bl 0x801d4860       # TPlyItem::run_state_query.
    mr 29, 3
    cmplwi 29, 30
    bgt deactivate

    li 24, 0
    lha 0, 0x32c(31)
    cmpwi 0, 0
    ble read_request
    mr 3, 31
    bl 0x801b7b98       # TWindowSubItem::is_usable (normal quick-menu gate).
    mr 24, 3

read_request:
    cmpwi 20, 0
    beq publish
    lwz 0, 16(28)
    cmpw 20, 0
    beq publish
    lwz 21, 4(27)       # Opcode.
    lwz 26, 8(27)       # Item or technique ID.
    lwz 5, 12(27)       # Clock observed by the theme.
    lwz 6, 16(27)       # Actor observed by the theme.
    lwz 7, 20(27)       # First word of the expected item record.
    sync
    lwz 0, 0(27)
    cmpw 20, 0
    bne publish
    stw 20, 16(28)
    li 0, 3             # Stale request.
    stw 0, 20(28)
    cmpwi 23, 0
    beq publish
    cmpw 22, 31
    bne publish
    cmpw 6, 31
    bne publish
    cmpwi 5, 0
    beq publish
    subf 5, 5, 25
    lis 6, 0x0100       # About 414 ms at the GameCube's 40.5 MHz time base.
    cmplw 5, 6
    bgt publish
    cmpwi 24, 0
    beq denied
    cmpwi 21, 3
    beq cast

    li 0, 4             # Missing item or mismatched type/record.
    stw 0, 20(28)
    addi 22, 1, 0x40
    mr 23, 29
find_item:
    cmpwi 23, 0
    beq publish
    lwz 0, 20(22)
    cmpw 0, 26
    bne next_item
    lwz 0, 8(22)
    cmpw 0, 7
    bne publish
    lbz 0, 8(22)
    cmpwi 21, 1
    beq use_item
    cmpwi 21, 2
    bne denied
    cmpwi 0, 0
    bne publish
    b equip_weapon
next_item:
    addi 22, 22, 28
    addi 23, 23, -1
    b find_item

use_item:
    cmpwi 0, 3
    bne publish
    mr 3, 31
    mr 4, 26
    bl 0x801b7ee8       # try_send_6x27_use_item.
    cmpwi 3, 0
    beq denied
    b success

equip_weapon:
    mr 3, 30
    mr 4, 26
    bl 0x801d4eb0       # Find this item in the local inventory.
    cmpwi 3, 0
    beq publish
    bl 0x801d5700       # Get the current item object.
    cmpwi 3, 0
    beq publish
    mr 23, 3
    mr 3, 31
    bl 0x80019704       # get_equipped_weapon.
    cmpw 3, 23
    beq success         # Selecting the active weapon leaves it equipped.
    mr 3, 31
    mr 4, 26
    li 5, 6
    bl 0x801ba08c       # send_6x25_equip_item, validates and dispatches locally.
    mr 3, 31
    bl 0x80019704
    cmpw 3, 23
    bne denied
    b success

cast:
    cmplwi 26, 18
    bgt denied
    add 3, 31, 26
    lbz 0, 0x470(3)     # PlayerTechniqueState::learned_levels.
    cmplwi 0, 0xff
    beq denied
    mr 3, 31
    mr 4, 26
    bl 0x801ccc5c       # Technique selection entry used by the quick menu.
    cmpwi 3, 0
    beq denied

success:
    li 0, 1
    stw 0, 20(28)
    mr 3, 30
    addi 4, 1, 0x40
    bl 0x801d4860
    mr 29, 3
    cmplwi 29, 30
    bgt deactivate
    b publish
denied:
    li 0, 2
    stw 0, 20(28)

publish:
    lis 0, 0x5053
    ori 0, 0, 0x4f31
    stw 0, 0(28)
    stw 31, 8(28)
    stw 29, 12(28)
    stw 24, 24(28)
    addi 3, 31, 0x470
    addi 4, 28, 0x20
    li 5, 19
    mtctr 5
copy_techniques:
    lbz 0, 0(3)
    stb 0, 0(4)
    addi 3, 3, 1
    addi 4, 4, 1
    bdnz copy_techniques

    addi 21, 1, 0x40
    addi 22, 28, 0x40
    li 20, 0
copy_item:
    cmpw 20, 29
    bge finish_snapshot
    li 5, 7
    mtctr 5
    mr 3, 21
    mr 4, 22
copy_record:
    lwz 0, 0(3)
    stw 0, 0(4)
    addi 3, 3, 4
    addi 4, 4, 4
    bdnz copy_record
    addi 3, 21, 8
    bl 0x8010ecfc       # TItemData::get_stack_count.
    stb 3, 28(22)
    li 0, 0
    stb 0, 0x500(1)
    addi 3, 21, 8
    addi 4, 1, 0x500
    bl 0x8010e58c       # TItemData::format_item_name (in-game language).
    addi 3, 1, 0x500
    addi 4, 22, 30
    li 5, 49
    mtctr 5
copy_name:
    lbz 0, 0(3)
    cmpwi 0, 0
    beq end_name
    stb 0, 0(4)
    addi 3, 3, 1
    addi 4, 4, 1
    bdnz copy_name
end_name:
    li 0, 0
    stb 0, 0(4)
    addi 21, 21, 28
    addi 22, 22, 80
    addi 20, 20, 1
    b copy_item

finish_snapshot:
    stw 25, 0x9a0(28)
    sync
    stw 25, 4(28)
    b return

deactivate:
    li 0, 0
    stw 0, 4(28)
    stw 0, 0x9a0(28)
    stw 0, 8(28)
    stw 0, 24(28)
    lwz 3, 0(27)
    stw 3, 16(28)
    li 0, 3
    stw 0, 20(28)
return:
    lmw 20, 0x610(1)
    lwz 0, 0x644(1)
    mtlr 0
    addi 1, 1, 0x640
    blr
