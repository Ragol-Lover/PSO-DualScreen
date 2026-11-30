# GPOJ8P rev 05. The offline single-view frame calls this at 0x801A3734.
# Keystone uses bare GPR numbers. See PROTOCOL.md for the shared layout.
    b entry
    b cursor_hook
    b arena_floor
arena_floor:
    lis 4, 0x805f
    ori 4, 4, 0x7000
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
    stw 0, 0x9dc(28)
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
    stw 0, 0x38(1)     # Leave this acknowledgement in place while a cast is armed.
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
    cmpwi 21, 4
    beq deploy_trap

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

deploy_trap:
    cmplwi 26, 3       # Damage (0), freeze (1) and confuse (3).
    bgt denied
    cmpwi 26, 2        # Slow is reserved for Battle rules.
    beq denied
    lwz 0, 0x890(31)   # CharacterAppearanceFields::classFlags.
    andi. 0, 0, 0x10  # CLASS_FLAG_ANDROID.
    beq denied
    add 5, 31, 26
    lbz 23, 0x7c4(5)
    cmplwi 23, 20
    bgt denied
    cmpwi 23, 0
    beq denied
    mr 3, 31
    mr 4, 26
    bl 0x801b894c      # TObjPlayer::send_trap_packet, including stock and cooldown.
    cmpwi 3, 0
    beq denied
    add 5, 31, 26
    lbz 0, 0x7c4(5)
    cmplw 0, 23
    bge denied
    b success

cast:
    cmplwi 26, 18
    bgt denied
    add 3, 31, 26
    lbz 0, 0x470(3)     # PlayerTechniqueState::learned_levels.
    cmplwi 0, 0xff
    beq denied
    lwz 0, 0x9a4(28)
    cmpw 0, 20
    beq cast_prepared
    lwz 0, 0x38(1)
    stw 0, 16(28)
    stw 20, 0x9a4(28)
    stw 31, 0x9a8(28)
    stw 26, 0x9ac(28)
    li 0, 0
    stw 0, 0x9b0(28)
    lwz 0, -0x4650(13)
    stw 0, 0x9b4(28)
    b publish_snapshot

cast_prepared:
    lwz 0, 0x9a8(28)
    cmpw 0, 31
    bne publish
    lwz 0, 0x9ac(28)
    cmpw 0, 26
    bne publish
    lwz 0, -0x4650(13)
    lwz 5, 0x9b4(28)
    cmpw 5, 0
    bne publish
    cmpwi 26, 2        # Rafoie, Zonde, Gizonde, Grants and Reverser need a target.
    beq verify_cast_target
    cmpwi 26, 6
    beq verify_cast_target
    cmpwi 26, 7
    beq verify_cast_target
    cmpwi 26, 9
    beq verify_cast_target
    cmpwi 26, 17
    bne perform_cast

verify_cast_target:
    lwz 0, 0x9b0(28)
    cmpwi 0, 1
    bne no_cast_target
    lwz 3, 0x424(31)
    cmpwi 3, 0
    beq no_cast_target
    li 4, 3
    mr 5, 26
    bl 0x8013c88c      # find_by_pos(technique mode, technique ID).
    cmpwi 3, 0
    beq no_cast_target
    lwz 0, 0x9c(3)    # Published target record count.
    cmpwi 0, 0
    ble no_cast_target
    lhz 0, 0xa0(3)    # First published target ID.
    cmplwi 0, 0xffff
    beq no_cast_target

perform_cast:
    mr 3, 31
    mr 4, 26
    bl 0x801ccc5c       # Technique selection entry used by the quick menu.
    cmpwi 3, 0
    beq denied
    b success

no_cast_target:
    li 0, 5
    stw 0, 20(28)
    b publish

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
    li 0, 0
    stw 0, 0x9a4(28)
publish_snapshot:
    lis 0, 0x5053
    ori 0, 0, 0x4f32
    stw 0, 0(28)
    stw 31, 8(28)
    stw 29, 12(28)
    stw 24, 24(28)
    lwz 0, -0x469c(13) # Memory-card character selection.
    stw 0, 0x9b8(28)
    lwz 0, 0x890(31)
    stw 0, 0x9bc(28)
    lwz 0, 0x85c(31)
    stw 0, 0x9c0(28)
    lwz 0, 0x860(31)
    stw 0, 0x9c4(28)
    lwz 0, 0x864(31)
    stw 0, 0x9c8(28)
    lwz 0, 0x868(31)
    stw 0, 0x9cc(28)
    lwz 0, 0x7c4(31)
    stw 0, 0x9d0(28)
    lbz 0, 0x88d(31)
    stb 0, 0x9d4(28)
    bl publish_map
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
    stw 25, 0x9dc(28)
    sync
    stw 25, 4(28)
    b return

deactivate:
    li 0, 0
    stw 0, 4(28)
    stw 0, 0x9dc(28)
    stw 0, 0x9a4(28)
    stw 0, 8(28)
    stw 0, 24(28)
    stw 0, 0x1000(28)
    stw 0, 0x1f80(28)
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

# TLOC_Start::run_task retains the actor in r30 and the cursor in r31 at
# the original bind_action_channels call. The game's regular candidate
# pass then applies the technique's range, angle and collision rules.
cursor_hook:
    stwu 1, -0x20(1)
    mflr 0
    stw 0, 0x24(1)
    bl 0x8013c914
    lis 6, 0x805f
    ori 6, 6, 0x5000
    lwz 0, 0x9a4(6)
    cmpwi 0, 0
    beq cursor_done
    lwz 5, 0xf00(6)
    cmpw 0, 5
    bne cursor_done
    lwz 5, 0x9a8(6)
    cmpw 5, 30
    bne cursor_done
    lwz 0, -0x4650(13)
    lwz 5, 0x9b4(6)
    cmpw 0, 5
    bne cursor_done
    lwz 7, 0x9ac(6)
    cmplwi 7, 18
    bgt cursor_done
    mr 3, 31
    mr 4, 30
    li 5, 0
    li 6, 3
    bl 0x8013cdd4      # setup_action_channel(cursor, player, 0, technique, id).
    lis 6, 0x805f
    li 0, 1
    stw 0, 0x59b0(6)
cursor_done:
    lwz 0, 0x24(1)
    mtlr 0
    addi 1, 1, 0x20
    blr

# A second, independently framed snapshot fits one EmuLnk read.
# r12 = map base, r3 = current count, r4 = write pointer.
publish_map:
    addi 12, 28, 0x1000
    li 0, 0
    stw 0, 0(12)
    stw 0, 0xf80(12)
    sync
    stw 31, 4(12)
    lwz 11, -0x4650(13)
    lwz 10, -0x464c(13)
    lwz 0, -0x4648(13)
    stw 11, 8(12)
    stw 10, 12(12)
    stw 0, 16(12)
    li 0, 0
    stw 0, 20(12)
    cmplwi 11, 17
    bgt map_finish
    lwz 0, -0x4514(13) # active_set_floor
    cmpw 0, 11
    bne map_finish

    lwz 5, -0x4da4(13) # registered_player_count
    lwz 6, -0x4da0(13) # registered_enemy_count
    add 0, 5, 6
    cmplwi 0, 396
    bgt map_landmarks
    cmplwi 6, 396
    bgt map_landmarks
    cmpwi 6, 0
    beq map_landmarks
    lis 7, 0x8051
    addi 7, 7, -0x24a0 # entity_table
    slwi 5, 5, 2
    add 7, 7, 5
    addi 4, 12, 0x20
    li 3, 0
    mtctr 6
map_enemy_loop:
    lwz 5, 0(7)
    cmpwi 5, 0
    beq map_enemy_next
    lhz 0, 4(5)       # TObject destruction flags.
    andi. 0, 0, 3
    bne map_enemy_next
    lwz 0, 0x30(5)
    andis. 6, 0, 0x0204
    bne map_enemy_next
    andi. 6, 0, 0x0800
    bne map_enemy_next
    lwz 0, 0x38(5)
    stw 0, 0(4)
    lwz 0, 0x40(5)
    stw 0, 4(4)
    addi 4, 4, 8
    addi 3, 3, 1
map_enemy_next:
    addi 7, 7, 4
    bdnz map_enemy_loop
    sth 3, 20(12)

map_landmarks:
    lwz 7, -0x4504(13) # current_floor_object_set_rows
    lwz 6, -0x4500(13) # current_floor_object_set_count
    cmpwi 7, 0
    beq map_finish
    cmplwi 6, 4096
    bgt map_finish
    cmpwi 6, 0
    beq map_finish
    mtctr 6
    addi 4, 12, 0xc80
    li 3, 0
map_object_loop:
    lhz 5, 0(7)
    cmpwi 5, 0
    beq map_start
    cmpwi 5, 0x155
    beq map_monument
    cmpwi 5, 0x156
    beq map_monument
    cmpwi 5, 0x2
    beq map_floor_exit
    cmpwi 5, 0x1b
    beq map_floor_exit
    cmpwi 5, 0x19
    beq map_goal
    cmpwi 5, 0x1c
    beq map_goal
    cmpwi 5, 0x140
    beq map_ruins_goal
    cmpwi 5, 0x160
    beq map_goal
    cmpwi 5, 0x201
    beq map_floor_exit
    cmpwi 5, 0x20a
    beq map_goal
    cmpwi 5, 0x280
    beq map_goal
    cmpwi 5, 0x2bc
    beq map_goal
    b map_object_next
map_start:
    lwz 0, 0x28(7)    # scale.x is the player/spawn slot.
    clrlwi. 0, 0, 1
    bne map_object_next
    lwz 0, 0x34(7)    # Main arrival or respawn set, not the reverse arrival.
    cmpwi 0, 0
    bne map_object_next
    li 5, 1
    b map_object_save
map_floor_exit:
    lwz 0, 0x34(7)
    cmpwi 0, 0        # No warp back to Pioneer 2.
    ble map_object_next
    cmpw 0, 11
    beq map_object_next
    cmpwi 5, 0x1b     # Quests can use a nonsequential floor order.
    beq map_goal
    cmpwi 5, 0x201    # Episode II's outdoor sections return to Central Control Area.
    beq map_goal
    cmpw 0, 11
    bgt map_goal
    cmpwi 10, 11      # A boss exit can lead to a lower-numbered floor.
    blt map_object_next
    b map_goal
map_ruins_goal:
    lwz 0, 0x3c(7)    # TObjGoalWarpAncient uses negative param 6 for the goal.
    cmpwi 0, 0
    bge map_object_next
map_goal:
    li 5, 2
    b map_object_save
map_monument:
    li 5, 3
map_object_save:
    lwz 0, 0x10(7)
    stw 0, 0(4)
    lwz 0, 0x18(7)
    stw 0, 4(4)
    stw 5, 8(4)
    addi 4, 4, 12
    addi 3, 3, 1
    cmpwi 3, 64
    beq map_counts
map_object_next:
    addi 7, 7, 0x44
    bdnz map_object_loop
map_counts:
    sth 3, 22(12)
map_finish:
    stw 25, 0xf80(12)
    sync
    stw 25, 0(12)
    blr
